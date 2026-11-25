import { createCertificateIssuedHandler } from "./handler.ts";

Deno.serve(createCertificateIssuedHandler());
