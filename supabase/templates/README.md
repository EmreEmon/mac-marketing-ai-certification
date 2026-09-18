# Academy authentication emails

Prepared templates; not yet applied to hosted Supabase.

| Supabase email | Body | Subject |
| --- | --- | --- |
| Confirm signup | confirmation.html | MMA Academy e-posta adresini doğrula |
| Reset password | recovery.html | MMA Academy parolanı sıfırla |

Preserve `{{ .ConfirmationURL }}` exactly in both templates. It verifies the request and preserves the configured callback. Do not replace it with a direct site URL.

The app uses email/password and Google; magic-link login has been removed. Signup confirmation and recovery still need an approved custom SMTP sender for reliable delivery. The built-in sender's limits do not affect ordinary password login. No SMTP credentials belong in this repository.

The recovery redirect adds `?auth_action=recovery` to the current origin/path. The existing localhost and deployed-site `/**` allowlist entries documented in the original handoff cover it. Verify the current hosted allowlist before public deployment. Recovery is routed to `#/reset-password` only after authentication validation.

Before launch, apply these two templates, configure the sender, and verify real signup/confirmation and password-reset delivery. Browser HTML previews are not email-client delivery tests.

Official references:
- https://supabase.com/docs/guides/auth/auth-email-templates
- https://supabase.com/docs/guides/auth/passwords
- https://supabase.com/docs/guides/auth/auth-smtp
