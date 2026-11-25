# Record Certopus issuance from Zapier

The existing Catch Hook accepts an issuance request and the Certopus action
creates, publishes, and emails the credential. Add a POST step after successful
credential creation to record the credential ID, issue date, and public
verification link against the existing issuance. The POST step only updates
Supabase.

## Supabase setup

1. Confirm the target project already has the service-only eligibility RPC and
   certificate issuance table. Deploy `certificate-issued` to that project with
   the JWT check enabled.
2. Generate a random 32-byte secret and store its encoded value as the
   `CERTIFICATE_CALLBACK_SECRET` Edge Function secret. Use the same value in the
   Zapier header below. Keep it in the project secret store and the dedicated
   Zap configuration.
3. Use the target project's public legacy `anon` JWT for the request's bearer
   token and API key. The gateway checks the JWT and the function separately
   verifies the callback secret. The Supabase service-role key stays inside the
   Edge Function.
   [Supabase authorization headers](https://supabase.com/docs/guides/functions/auth-headers)

## Zapier POST step

In the Marketing AI Certification Zap, place **Webhooks by Zapier → POST**
immediately after **Certopus → Create Credential**. Run the POST only after that
Certopus action succeeds. Set the URL to
`https://<project-ref>.supabase.co/functions/v1/certificate-issued` and choose
**JSON** as the payload type. Map these three fields at the top level.

| Field           | Value                                                                                              |
| --------------- | -------------------------------------------------------------------------------------------------- |
| `issuanceId`    | **Issuance Id** from the original Catch Hook request                                               |
| `certificateId` | **Certificate ID** from the successful Create Credential output                                    |
| `issuedDate`    | **Issue Date** from the successful Create Credential output in `DD/MM/YYYY` or `YYYY-MM-DD` format |

| Header                          | Value                                              |
| ------------------------------- | -------------------------------------------------- |
| `Authorization`                 | `Bearer <legacy public anon JWT for this project>` |
| `apikey`                        | The same legacy public anon JWT                    |
| `Content-Type`                  | `application/json`                                 |
| `x-certificate-callback-secret` | The matching `CERTIFICATE_CALLBACK_SECRET` value   |

The callback accepts a UUID issuance ID and a 32-character hexadecimal
certificate ID. It builds `https://certopus.com/c/<certificateId>` and stores
the certificate's calendar date at midnight UTC. The issuance ID links the
result to the learner already on the row. Supply only the three mapped fields
above. Certopus ID and date fields may arrive as single-item line-item arrays;
the callback accepts exactly one item and rejects empty or multiple-item arrays.

## Verify and recover

```sh
deno test --allow-env supabase/functions/certificate-issued/handler_test.ts
deno check supabase/functions/certificate-issued/index.ts
```

For a controlled end-to-end test, confirm that one approved credential moves
from `queued` or `issuing` to `issued`. Check the ID, issue date, and URL in the
completion page after refresh. A successful callback responds with HTTP 200 and
`{"status":"issued"}`. A replay of the same POST for the same credential also
returns 200. To test the recording step with an existing credential, replay only
the POST step after confirming its inputs. Replaying credential creation can
send another email and consume a Certopus credit.

A 401 indicates the JWT or callback secret needs checking. A 404 means that the
issuance ID does not identify a Certopus request for the Marketing AI
Certification course in that Supabase project. A 409 can indicate a different
certificate ID already recorded, a request outside `queued` or `issuing`, or an
ineligible learner. Inspect the corresponding Zap History and issuance row
before attempting recovery. If Certopus issued a credential and its POST step
failed temporarily, retry only the POST step with the same issuance ID and
credential result.
