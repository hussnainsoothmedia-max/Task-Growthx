<?php
/**
 * Shared settings for the Decap CMS GitHub login (/oauth/auth/ and /oauth/callback/).
 *
 * The GitHub OAuth App's client ID and secret are NOT stored here or in the repo.
 * Put them in a file ONE FOLDER ABOVE public_html on Hostinger, named
 * decap-oauth.php, with this content:
 *
 *   <?php
 *   return [
 *     'client_id'     => 'your GitHub OAuth App client ID',
 *     'client_secret' => 'your GitHub OAuth App client secret',
 *   ];
 */

// Block direct visits to this file
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === basename(__FILE__)) {
    http_response_code(404);
    exit;
}

const DECAP_ALLOWED_ORIGINS = [
    'https://hussnainahmad.com',
    'https://www.hussnainahmad.com',
];

function decap_settings(): array
{
    $candidates = [
        dirname($_SERVER['DOCUMENT_ROOT'] ?? __DIR__) . '/decap-oauth.php', // one level above public_html
        dirname(__DIR__, 2) . '/decap-oauth.php',
    ];
    foreach ($candidates as $file) {
        if (is_readable($file)) {
            $cfg = require $file;
            if (is_array($cfg) && !empty($cfg['client_id']) && !empty($cfg['client_secret'])) {
                return $cfg;
            }
        }
    }
    // Environment variables also work, if your host lets you set them
    $id = getenv('DECAP_GITHUB_CLIENT_ID');
    $secret = getenv('DECAP_GITHUB_CLIENT_SECRET');
    if ($id && $secret) {
        return ['client_id' => $id, 'client_secret' => $secret];
    }
    return [];
}

function decap_redirect_uri(): string
{
    return 'https://' . ($_SERVER['HTTP_HOST'] ?? 'hussnainahmad.com') . '/oauth/callback/';
}

/** Sends the result back to the admin window that opened this popup. */
function decap_finish(string $status, array $payload): void
{
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    $message = 'authorization:github:' . $status . ':' . json_encode($payload, JSON_UNESCAPED_SLASHES);
    $origins = json_encode(DECAP_ALLOWED_ORIGINS);
    $msg = json_encode($message);
    echo <<<HTML
<!doctype html>
<html><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Signing in…</title></head>
<body>
<p>Signing in… you can close this window if it stays open.</p>
<script>
(function () {
  var allowed = {$origins};
  function receive(e) {
    if (allowed.indexOf(e.origin) === -1) return;
    window.opener.postMessage({$msg}, e.origin);
    window.removeEventListener("message", receive, false);
  }
  if (!window.opener) return;
  window.addEventListener("message", receive, false);
  window.opener.postMessage("authorizing:github", "*");
})();
</script>
</body></html>
HTML;
    exit;
}
