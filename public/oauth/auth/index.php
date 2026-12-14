<?php
/**
 * Step 1 of the admin login: send the browser to GitHub to approve access.
 * Decap CMS opens this page in a popup.
 */
require __DIR__ . '/../_config.php';

$cfg = decap_settings();
if (!$cfg) {
    decap_finish('error', ['message' => 'Admin login is not set up yet: decap-oauth.php is missing on the server.']);
}

$state = bin2hex(random_bytes(16));
setcookie('decap_oauth_state', $state, [
    'expires' => time() + 600,
    'path' => '/oauth/',
    'secure' => true,
    'httponly' => true,
    'samesite' => 'Lax',
]);

$query = http_build_query([
    'client_id' => $cfg['client_id'],
    'redirect_uri' => decap_redirect_uri(),
    // Public repo: public_repo is enough. If you make the repo private, change this to 'repo,user'.
    'scope' => 'public_repo,user',
    'state' => $state,
]);

header('Cache-Control: no-store');
header('Location: https://github.com/login/oauth/authorize?' . $query, true, 302);
exit;
