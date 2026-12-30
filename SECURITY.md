# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| Latest release | Yes |
| Anything older | No (please update) |

## Reporting a Vulnerability

IRIS AI Launcher requests sensitive Android permissions (Accessibility, Notification Listener, Overlay, Biometrics) to power its launcher and floating copilot features. We take security and privacy reports seriously.

Please **do not** open a public GitHub issue for security vulnerabilities. Instead:

1. Use **GitHub Security Advisories** (`Security` tab -> `Report a vulnerability`) on [OmVK/Iris-ai-launcher](https://github.com/OmVK/Iris-ai-launcher/security/advisories).
2. Include:
   - App version (`versionName` / `versionCode`) and Android version
   - Clear reproduction steps or proof-of-concept
   - Impact assessment (data exposure, permission bypass, crash, etc.)

We aim to acknowledge reports within 72 hours and coordinate a fix before public disclosure.

## Security Design Principles

- API keys are stored via `SecureStorage` (AES-GCM with a non-extractable key) / Android Keystore — never hardcoded.
- Gemini API keys are transmitted via the `x-goog-api-key` header, never in URL query strings.
- OTP codes and sensitive banking notifications are redacted before cloud AI processing and excluded from Copilot Keyboard Bar chips and reminder extraction.
- No `eval()` — arithmetic expressions use `src/utils/safeMath.js`.
- Network fetches and shell helpers enforce explicit allowlists.
