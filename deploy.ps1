#!/usr/bin/env pwsh

param(
    [Parameter(Mandatory = $true)]
    [string]$Domain,

    [string]$MailSubdomain = "mail",
    [string]$SendSubdomain = "",
    [string]$WorkerName = "tempmail",
    [string]$KvNamespaceTitle = "tempmail-kv",
    [string]$CloudflareApiToken = $env:CLOUDFLARE_API_TOKEN,
    [string]$CloudflareAccountId = $env:CLOUDFLARE_ACCOUNT_ID,
    [string]$CloudflareZoneId = $env:CLOUDFLARE_ZONE_ID,
    [string]$ResendApiKey = $env:RESEND_API_KEY,
    [int]$MailTtl = 3600,
    [switch]$EnableAccess,
    [string[]]$AccessAllowedEmails = @(),
    [string]$AccessSessionDuration = "720h",
    [string[]]$AccessIdentityProviderIds = @(),
    [string]$AccessAppName = "",
    [string]$AccessPolicyName = "",
    [string]$AccessOrganizationName = "",
    [string]$AccessAuthDomain = "",
    [switch]$AccessUseOtp,
    [switch]$SkipMain,
    [switch]$SkipResendVerification
)

$ErrorActionPreference = "Stop"

function Info($msg) { Write-Host "[INFO]  $msg" -ForegroundColor Cyan }
function Ok($msg) { Write-Host "[OK]    $msg" -ForegroundColor Green }
function Warn($msg) { Write-Host "[WARN]  $msg" -ForegroundColor Yellow }
function Fail($msg) { throw $msg }

function Require-Value($value, $name) {
    if ([string]::IsNullOrWhiteSpace($value)) {
        Fail "Missing required value: $name"
    }
    return $value.Trim()
}

function Ensure-Wrangler() {
    if (-not (Get-Command "wrangler" -ErrorAction SilentlyContinue)) {
        Fail "wrangler is required. Install it first with: npm install -g wrangler"
    }
}

function Invoke-JsonApi {
    param(
        [Parameter(Mandatory = $true)][ValidateSet("GET", "POST", "PUT", "PATCH", "DELETE")] [string]$Method,
        [Parameter(Mandatory = $true)][string]$Uri,
        [Parameter(Mandatory = $true)][hashtable]$Headers,
        $Body = $null
    )

    $params = @{
        Method = $Method
        Uri = $Uri
        Headers = $Headers
    }

    if ($null -ne $Body) {
        $params["ContentType"] = "application/json"
        $params["Body"] = ($Body | ConvertTo-Json -Depth 10)
    }

    return Invoke-RestMethod @params
}

function Invoke-CloudflareApi {
    param(
        [Parameter(Mandatory = $true)][ValidateSet("GET", "POST", "PUT", "PATCH", "DELETE")] [string]$Method,
        [Parameter(Mandatory = $true)][string]$Path,
        $Body = $null
    )

    $headers = @{
        Authorization = "Bearer $script:CloudflareApiToken"
    }

    $response = Invoke-JsonApi -Method $Method -Uri "https://api.cloudflare.com/client/v4$Path" -Headers $headers -Body $Body
    if (-not $response.success) {
        $errorText = ($response.errors | ConvertTo-Json -Depth 10 -Compress)
        Fail "Cloudflare API failed: $Path => $errorText"
    }
    return $response.result
}

function Invoke-AccessApi {
    param(
        [Parameter(Mandatory = $true)][ValidateSet("GET", "POST", "PUT", "PATCH", "DELETE")] [string]$Method,
        [Parameter(Mandatory = $true)][string]$Path,
        $Body = $null
    )

    try {
        return Invoke-CloudflareApi -Method $Method -Path "/accounts/$script:CloudflareAccountId/access$Path" -Body $Body
    }
    catch {
        $message = $_.Exception.Message
        if ($_.ErrorDetails.Message) {
            $message = $_.ErrorDetails.Message
        }
        Fail "Cloudflare Access API failed: $Path => $message. Required token permissions usually include 'Access: Apps and Policies Write' and, when creating OTP, 'Access: Organizations, Identity Providers, and Groups Write'."
    }
}

function Invoke-ResendApi {
    param(
        [Parameter(Mandatory = $true)][ValidateSet("GET", "POST", "PATCH", "DELETE")] [string]$Method,
        [Parameter(Mandatory = $true)][string]$Path,
        $Body = $null
    )

    $headers = @{
        Authorization = "Bearer $script:ResendApiKey"
    }

    try {
        return Invoke-JsonApi -Method $Method -Uri "https://api.resend.com$Path" -Headers $headers -Body $Body
    }
    catch {
        $message = $_.Exception.Message
        if ($_.ErrorDetails.Message) {
            $message = $_.ErrorDetails.Message
        }
        Fail "Resend API failed: $Path => $message"
    }
}

function Ensure-PlaceholderDnsRecord($hostname) {
    Info "Ensuring proxied DNS record exists for $hostname"
    $query = "/zones/$script:CloudflareZoneId/dns_records?type=A&name=$hostname"
    $existing = @(Invoke-CloudflareApi -Method GET -Path $query)
    $body = @{
        type = "A"
        name = $hostname
        content = "192.0.2.1"
        ttl = 1
        proxied = $true
        comment = "Managed by deploy.ps1"
    }

    if ($existing.Count -gt 0) {
        $record = $existing[0]
        if ($record.content -ne "192.0.2.1" -or -not $record.proxied) {
            Invoke-CloudflareApi -Method PUT -Path "/zones/$script:CloudflareZoneId/dns_records/$($record.id)" -Body $body | Out-Null
        }
    }
    else {
        Invoke-CloudflareApi -Method POST -Path "/zones/$script:CloudflareZoneId/dns_records" -Body $body | Out-Null
    }

    Ok "Access hostname DNS is ready"
}

function Ensure-EmailRoutingDns() {
    Info "Enabling Cloudflare Email Routing"
    try {
        Invoke-CloudflareApi -Method POST -Path "/zones/$script:CloudflareZoneId/email/routing/dns" | Out-Null
    }
    catch {
        Warn "POST /email/routing/dns failed; trying legacy /email/routing/enable"
        Invoke-CloudflareApi -Method POST -Path "/zones/$script:CloudflareZoneId/email/routing/enable" -Body @{} | Out-Null
    }
    Ok "Email Routing DNS is configured"
}

function Ensure-CatchAllWorkerRule() {
    Info "Binding catch-all rule to Worker $script:WorkerName"
    $body = @{
        actions = @(
            @{
                type = "worker"
                value = @($script:WorkerName)
            }
        )
        enabled = $true
        matchers = @(
            @{
                type = "all"
            }
        )
        name = "Catch-all to $script:WorkerName"
    }

    Invoke-CloudflareApi -Method PUT -Path "/zones/$script:CloudflareZoneId/email/routing/rules/catch_all" -Body $body | Out-Null
    Ok "Catch-all now points to the Worker"
}

function Get-NormalizedEmailList($emails) {
    return @(
        $emails |
        Where-Object { -not [string]::IsNullOrWhiteSpace($_) } |
        ForEach-Object { $_.Trim().ToLowerInvariant() } |
        Select-Object -Unique
    )
}

function ConvertTo-AccessSlug {
    param(
        [Parameter(Mandatory = $true)][string]$Value
    )

    $slug = $Value.Trim().ToLowerInvariant()
    $slug = [regex]::Replace($slug, "[^a-z0-9-]+", "-")
    $slug = [regex]::Replace($slug, "-{2,}", "-")
    $slug = $slug.Trim("-")

    if ([string]::IsNullOrWhiteSpace($slug)) {
        return "access"
    }

    return $slug
}

function Get-DefaultAccessAuthDomain {
    param(
        [Parameter(Mandatory = $true)][string]$domain,
        [Parameter(Mandatory = $true)][string]$accountId
    )

    $accountSuffixLength = [Math]::Min(8, $accountId.Length)
    $accountSuffix = $accountId.Substring(0, $accountSuffixLength).ToLowerInvariant()
    $slug = ConvertTo-AccessSlug -Value "tempmail-$domain"
    $maxLabelLength = 63
    $suffix = "-$accountSuffix"
    $maxSlugLength = $maxLabelLength - $suffix.Length

    if ($slug.Length -gt $maxSlugLength) {
        $slug = $slug.Substring(0, $maxSlugLength).Trim("-")
    }

    if ([string]::IsNullOrWhiteSpace($slug)) {
        $slug = "tempmail"
    }

    return "$slug$suffix.cloudflareaccess.com"
}

function Ensure-AccessOrganization() {
    $path = "/accounts/$script:CloudflareAccountId/access/organizations"
    Info "Ensuring Cloudflare Zero Trust organization is enabled"

    $headers = @{
        Authorization = "Bearer $script:CloudflareApiToken"
    }

    try {
        $organizationResponse = Invoke-JsonApi -Method GET -Uri "https://api.cloudflare.com/client/v4$path" -Headers $headers
        if ($organizationResponse.success -and $organizationResponse.result) {
            $organization = $organizationResponse.result
            Ok "Using Access organization $($organization.auth_domain)"
            return $organization
        }
    }
    catch {
        $rawMessage = $_.Exception.Message
        $detailsMessage = $null
        if ($_.Exception.Response) {
            try {
                $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
                $detailsMessage = $reader.ReadToEnd()
            }
            catch {
                $detailsMessage = $null
            }
        }

        if ($detailsMessage -and $detailsMessage -notmatch "access\.api\.error\.not_enabled") {
            Fail "Cloudflare Access organization check failed: $detailsMessage. Required token permissions usually include 'Access: Organizations, Identity Providers, and Groups Write'."
        }

        if (-not $detailsMessage -and $rawMessage -notmatch "not_enabled") {
            Fail "Cloudflare Access organization check failed: $rawMessage. Required token permissions usually include 'Access: Organizations, Identity Providers, and Groups Write'."
        }
    }

    $organization = Invoke-CloudflareApi -Method POST -Path $path -Body @{
        name = $script:AccessOrganizationName
        auth_domain = $script:AccessAuthDomain
        session_duration = $script:AccessSessionDuration
    }

    Ok "Created Access organization $($organization.auth_domain)"
    return $organization
}

function Ensure-OneTimePinIdentityProvider() {
    Info "Ensuring One-Time PIN identity provider exists"
    $providers = @(Invoke-AccessApi -Method GET -Path "/identity_providers")
    $provider = $providers | Where-Object { $_.type -eq "onetimepin" } | Select-Object -First 1

    if (-not $provider) {
        $provider = Invoke-AccessApi -Method POST -Path "/identity_providers" -Body @{
            name = "One-time PIN login"
            type = "onetimepin"
            config = @{}
        }
    }

    Ok "Using Access identity provider $($provider.id) ($($provider.name))"
    return $provider.id
}

function Resolve-AccessIdentityProviderIds() {
    if ($script:AccessIdentityProviderIds.Count -gt 0) {
        return @($script:AccessIdentityProviderIds)
    }

    if ($script:AccessUseOtp) {
        return @((Ensure-OneTimePinIdentityProvider))
    }

    Warn "No Access identity provider IDs were provided. Access will use whichever IdPs already exist in your Zero Trust account."
    return @()
}

function Ensure-AccessApplication($hostname, $allowedIdps) {
    Info "Ensuring Cloudflare Access application exists for $hostname"
    $apps = @(Invoke-AccessApi -Method GET -Path "/apps")
    $app = $apps | Where-Object { $_.type -eq "self_hosted" -and $_.domain -eq $hostname } | Select-Object -First 1

    $body = @{
        name = $script:AccessAppName
        domain = $hostname
        type = "self_hosted"
        session_duration = $script:AccessSessionDuration
        app_launcher_visible = $false
        service_auth_401_redirect = $true
    }

    if ($allowedIdps.Count -gt 0) {
        $body["allowed_idps"] = @($allowedIdps)
        $body["auto_redirect_to_identity"] = ($allowedIdps.Count -eq 1)
    }

    if ($app) {
        $app = Invoke-AccessApi -Method PUT -Path "/apps/$($app.id)" -Body $body
        Ok "Updated Access application $($app.id)"
        return $app
    }

    $app = Invoke-AccessApi -Method POST -Path "/apps" -Body $body
    Ok "Created Access application $($app.id)"
    return $app
}

function New-AccessIncludeRules($emails) {
    return @(
        $emails | ForEach-Object {
            @{
                email = @{
                    email = $_
                }
            }
        }
    )
}

function Ensure-AccessPolicy($appId, $allowedEmails) {
    Info "Ensuring Access allow policy exists for the protected UI"
    $policies = @(Invoke-AccessApi -Method GET -Path "/apps/$appId/policies")
    $policy = $policies | Where-Object { $_.name -eq $script:AccessPolicyName } | Select-Object -First 1
    $body = @{
        name = $script:AccessPolicyName
        decision = "allow"
        include = @(New-AccessIncludeRules -emails $allowedEmails)
        precedence = 1
    }

    if ($policy) {
        $policy = Invoke-AccessApi -Method PUT -Path "/apps/$appId/policies/$($policy.id)" -Body $body
        Ok "Updated Access policy $($policy.id)"
        return $policy
    }

    $policy = Invoke-AccessApi -Method POST -Path "/apps/$appId/policies" -Body $body
    Ok "Created Access policy $($policy.id)"
    return $policy
}

function Ensure-AccessProtection($hostname) {
    $allowedEmails = @(Get-NormalizedEmailList -emails $script:AccessAllowedEmails)
    if ($allowedEmails.Count -eq 0) {
        Fail "EnableAccess requires at least one email in -AccessAllowedEmails or ACCESS_ALLOW_EMAILS."
    }

    $organization = Ensure-AccessOrganization
    $allowedIdps = @(Resolve-AccessIdentityProviderIds)
    $app = Ensure-AccessApplication -hostname $hostname -allowedIdps $allowedIdps
    $policy = Ensure-AccessPolicy -appId $app.id -allowedEmails $allowedEmails

    Ok "Cloudflare Access is protecting https://$hostname"
    return @{
        organization = $organization
        app = $app
        policy = $policy
        allowedEmails = $allowedEmails
        allowedIdps = $allowedIdps
    }
}

function Ensure-KvNamespace() {
    Info "Checking KV namespace"
    $env:CLOUDFLARE_API_TOKEN = $script:CloudflareApiToken
    $env:CLOUDFLARE_ACCOUNT_ID = $script:CloudflareAccountId

    $listJson = wrangler kv namespace list 2>$null
    $list = @()
    if ($listJson) {
        $list = $listJson | ConvertFrom-Json
    }

    $existing = $list | Where-Object { $_.title -eq $script:KvNamespaceTitle } | Select-Object -First 1
    if ($existing) {
        Ok "Reusing KV namespace $($existing.id)"
        return $existing.id
    }

    Info "Creating KV namespace $script:KvNamespaceTitle"
    $createOutput = wrangler kv namespace create $script:KvNamespaceTitle 2>&1
    $match = [regex]::Match(($createOutput -join "`n"), 'id\s*=\s*"([a-f0-9]{32})"')
    if (-not $match.Success) {
        Fail "Could not extract KV namespace id from wrangler output: $createOutput"
    }

    $kvId = $match.Groups[1].Value
    Ok "KV namespace created: $kvId"
    return $kvId
}

function Write-WranglerToml($kvId, $mailHost, $sendDomain) {
    Info "Writing wrangler.toml"
    $content = @"
name = "$script:WorkerName"
main = "src/worker.js"
compatibility_date = "2024-09-23"
workers_dev = false
preview_urls = false

[[kv_namespaces]]
binding = "MAIL_KV"
id = "$kvId"

[[routes]]
pattern = "$mailHost/*"
zone_name = "$script:Domain"

[vars]
MAIL_DOMAIN = "$script:Domain"
SEND_DOMAIN = "$sendDomain"
MAIL_TTL = "$script:MailTtl"
"@

    Set-Content -Path "wrangler.toml" -Value $content -Encoding UTF8
    Ok "wrangler.toml updated"
}

function Set-WorkerSecret($name, $value) {
    Info "Writing Worker secret $name"
    $value | wrangler secret put $name | Out-Null
    Ok "Worker secret $name updated"
}

function Deploy-Worker() {
    Info "Deploying Worker"
    wrangler deploy
    if ($LASTEXITCODE -ne 0) {
        Fail "wrangler deploy failed"
    }
    Ok "Worker deployed"
}

function Get-ResendDomainByName($name) {
    $domains = Invoke-ResendApi -Method GET -Path "/domains"
    return $domains.data | Where-Object { $_.name -eq $name } | Select-Object -First 1
}

function Ensure-ResendDomain($sendDomain) {
    Info "Ensuring Resend domain exists: $sendDomain"
    $domain = Get-ResendDomainByName -name $sendDomain
    if (-not $domain) {
        $domain = Invoke-ResendApi -Method POST -Path "/domains" -Body @{
            name = $sendDomain
        }
    }

    $detail = Invoke-ResendApi -Method GET -Path "/domains/$($domain.id)"
    Ok "Resend domain status: $($detail.status)"
    return $detail
}

function Get-DnsRecordFqdn {
    param(
        [Parameter(Mandatory = $true)][string]$RecordName
    )

    $name = $RecordName.Trim()
    if ($name -eq "@") {
        return $script:Domain
    }

    if ($name -eq $script:Domain -or $name -like "*.$script:Domain") {
        return $name
    }

    $nameParts = $name.Split(".")
    $domainParts = $script:Domain.Split(".")
    $maxOverlap = [Math]::Min($nameParts.Count, $domainParts.Count)

    for ($overlap = $maxOverlap; $overlap -gt 0; $overlap--) {
        $nameSuffix = ($nameParts[($nameParts.Count - $overlap)..($nameParts.Count - 1)] -join ".")
        $domainPrefix = ($domainParts[0..($overlap - 1)] -join ".")
        if ($nameSuffix -eq $domainPrefix) {
            $remaining = $domainParts[$overlap..($domainParts.Count - 1)]
            if ($remaining.Count -eq 0) {
                return $name
            }

            return "$name.$($remaining -join ".")"
        }
    }

    return "$name.$script:Domain"
}

function Ensure-DnsRecord($record) {
    $fqdn = Get-DnsRecordFqdn -RecordName $record.name

    Info "Syncing DNS record $($record.type) $($record.name)"

    $existing = @(Invoke-CloudflareApi -Method GET -Path "/zones/$script:CloudflareZoneId/dns_records?type=$($record.type)&name=$fqdn")
    $body = @{
        type = $record.type
        name = $fqdn
        ttl = 1
        content = $record.value
    }

    if ($record.type -eq "MX" -and $record.priority) {
        $body["priority"] = [int]$record.priority
    }

    if ($record.type -in @("A", "AAAA", "CNAME")) {
        $body["proxied"] = $false
    }

    if ($existing.Count -gt 0) {
        $recordId = $existing[0].id
        Invoke-CloudflareApi -Method PUT -Path "/zones/$script:CloudflareZoneId/dns_records/$recordId" -Body $body | Out-Null
    }
    else {
        Invoke-CloudflareApi -Method POST -Path "/zones/$script:CloudflareZoneId/dns_records" -Body $body | Out-Null
    }
}

function Ensure-ResendDns($domainDetail) {
    Info "Syncing Resend verification DNS records"
    foreach ($record in $domainDetail.records) {
        Ensure-DnsRecord -record $record
    }
    Ok "Resend DNS records are synced"
}

function Verify-ResendDomain($domainId) {
    Info "Triggering Resend domain verification"
    Invoke-ResendApi -Method POST -Path "/domains/$domainId/verify" | Out-Null

    for ($i = 0; $i -lt 24; $i++) {
        Start-Sleep -Seconds 10
        $detail = Invoke-ResendApi -Method GET -Path "/domains/$domainId"
        Info "Resend status: $($detail.status)"
        if ($detail.status -eq "verified") {
            Ok "Resend domain verified"
            return $detail
        }
    }

    Warn "Resend domain is still not verified; DNS propagation may still be in progress"
    return (Invoke-ResendApi -Method GET -Path "/domains/$domainId")
}

$script:Domain = Require-Value $Domain "Domain"
$script:WorkerName = $WorkerName.Trim()
$script:KvNamespaceTitle = $KvNamespaceTitle.Trim()
$script:MailTtl = $MailTtl
$script:EnableAccess = $EnableAccess.IsPresent
$rawAccessAllowedEmails = @($AccessAllowedEmails)
if ($rawAccessAllowedEmails.Count -eq 0 -and -not [string]::IsNullOrWhiteSpace($env:ACCESS_ALLOW_EMAILS)) {
    $rawAccessAllowedEmails = $env:ACCESS_ALLOW_EMAILS -split "[,;]"
}
$script:AccessAllowedEmails = @(Get-NormalizedEmailList -emails $rawAccessAllowedEmails)
$script:AccessSessionDuration = Require-Value $AccessSessionDuration "AccessSessionDuration"
$script:AccessIdentityProviderIds = @(
    $AccessIdentityProviderIds |
    Where-Object { -not [string]::IsNullOrWhiteSpace($_) } |
    ForEach-Object { $_.Trim() } |
    Select-Object -Unique
)
$script:AccessUseOtp = $AccessUseOtp.IsPresent -or ($script:EnableAccess -and $script:AccessIdentityProviderIds.Count -eq 0)

if ($SkipMain) {
    return
}

$script:CloudflareApiToken = Require-Value $CloudflareApiToken "CLOUDFLARE_API_TOKEN"
$script:CloudflareAccountId = Require-Value $CloudflareAccountId "CLOUDFLARE_ACCOUNT_ID"
$script:CloudflareZoneId = Require-Value $CloudflareZoneId "CLOUDFLARE_ZONE_ID"
$script:ResendApiKey = Require-Value $ResendApiKey "RESEND_API_KEY"

$mailHost = "$MailSubdomain.$script:Domain"
$sendDomain = $script:Domain
if (-not [string]::IsNullOrWhiteSpace($SendSubdomain)) {
    $sendDomain = "$($SendSubdomain.Trim()).$script:Domain"
}
$script:AccessAppName = if ([string]::IsNullOrWhiteSpace($AccessAppName)) {
    "$script:WorkerName Access"
}
else {
    $AccessAppName.Trim()
}
$script:AccessPolicyName = if ([string]::IsNullOrWhiteSpace($AccessPolicyName)) {
    "Allow listed emails for $mailHost"
}
else {
    $AccessPolicyName.Trim()
}
$script:AccessOrganizationName = if ([string]::IsNullOrWhiteSpace($AccessOrganizationName)) {
    "$script:Domain Access"
}
else {
    $AccessOrganizationName.Trim()
}
$script:AccessAuthDomain = if ([string]::IsNullOrWhiteSpace($AccessAuthDomain)) {
    Get-DefaultAccessAuthDomain -domain $script:Domain -accountId $script:CloudflareAccountId
}
else {
    $candidate = $AccessAuthDomain.Trim().ToLowerInvariant()
    if ($candidate -notlike "*.cloudflareaccess.com") {
        $candidate = "$candidate.cloudflareaccess.com"
    }
    $candidate
}

if (-not $script:ResendApiKey.StartsWith("re_")) {
    Warn "RESEND_API_KEY does not look like a normal Resend API key. Resend keys usually start with re_."
}

Ensure-Wrangler
Ensure-PlaceholderDnsRecord -hostname $mailHost
$kvId = Ensure-KvNamespace
Write-WranglerToml -kvId $kvId -mailHost $mailHost -sendDomain $sendDomain
Set-WorkerSecret -name "RESEND_API_KEY" -value $script:ResendApiKey
Deploy-Worker
Ensure-EmailRoutingDns
Ensure-CatchAllWorkerRule
$accessState = $null
if ($script:EnableAccess) {
    $accessState = Ensure-AccessProtection -hostname $mailHost
}
$resendDomain = Ensure-ResendDomain -sendDomain $sendDomain
Ensure-ResendDns -domainDetail $resendDomain

if (-not $SkipResendVerification) {
    $resendDomain = Verify-ResendDomain -domainId $resendDomain.id
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Magenta
Write-Host "Deployment complete" -ForegroundColor Green
Write-Host "Web UI: https://$mailHost" -ForegroundColor Cyan
Write-Host "Mail domain: $script:Domain" -ForegroundColor Cyan
Write-Host "Sender domain: $sendDomain" -ForegroundColor Cyan
Write-Host "Resend status: $($resendDomain.status)" -ForegroundColor Cyan
if ($accessState) {
    Write-Host "Access protected: enabled" -ForegroundColor Cyan
    Write-Host "Access allow list: $($accessState.allowedEmails -join ', ')" -ForegroundColor Cyan
}
Write-Host "========================================" -ForegroundColor Magenta
