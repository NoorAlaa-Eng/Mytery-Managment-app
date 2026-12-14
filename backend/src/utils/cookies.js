const { cookieSecure } = require('../config/env');

const SESSION_COOKIE = 'ms_session';
const CSRF_COOKIE = 'ms_csrf';

function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};

  return header.split(';').reduce((cookies, part) => {
    const separator = part.indexOf('=');
    if (separator === -1) return cookies;
    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (!name) return cookies;
    try {
      cookies[name] = decodeURIComponent(value);
    } catch {
      cookies[name] = value;
    }
    return cookies;
  }, {});
}

function serializeCookie(name, value, { maxAgeSeconds, httpOnly }) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'SameSite=Lax', `Max-Age=${maxAgeSeconds}`];
  if (httpOnly) parts.push('HttpOnly');
  if (cookieSecure) parts.push('Secure');
  return parts.join('; ');
}

function setSessionCookies(res, { token, csrfToken, maxAgeSeconds }) {
  res.append('Set-Cookie', serializeCookie(SESSION_COOKIE, token, { maxAgeSeconds, httpOnly: true }));
  res.append('Set-Cookie', serializeCookie(CSRF_COOKIE, csrfToken, { maxAgeSeconds, httpOnly: false }));
}

function clearSessionCookies(res) {
  res.append('Set-Cookie', serializeCookie(SESSION_COOKIE, '', { maxAgeSeconds: 0, httpOnly: true }));
  res.append('Set-Cookie', serializeCookie(CSRF_COOKIE, '', { maxAgeSeconds: 0, httpOnly: false }));
}

module.exports = { SESSION_COOKIE, CSRF_COOKIE, parseCookies, setSessionCookies, clearSessionCookies };
