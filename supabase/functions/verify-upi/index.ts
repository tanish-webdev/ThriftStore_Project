// POST { "amount": "2499.42", "utr": "123456789012" }  with header  x-webhook-secret
import { createClient } from "npm:@supabase/supabase-js@2";

const reply = (status: number, result: string) =>
  new Response(JSON.stringify({ result }), { status, headers: { "Content-Type": "application/json" } });

const digest = async (s: string) =>
  new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405, "method_not_allowed");

  const secret = Deno.env.get("WEBHOOK_SECRET") ?? "";
  const [a, b] = await Promise.all([digest(secret), digest(req.headers.get("x-webhook-secret") ?? "")]);
  const diff = a.reduce((acc, v, i) => acc | (v ^ b[i]), 0);
  if (secret.length < 24 || diff !== 0) return reply(401, "unauthorized");

  const body = await req.json().catch(() => null);
  const amountText = String(body?.amount ?? "").replace(/[₹,\s]|INR|Rs\.?/gi, "");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(amountText)) return reply(400, "bad_amount");

  const rawUtr = String(body?.utr ?? "").trim();
  const utr = /^\d{12}$/.test(rawUtr) ? rawUtr : null; // many UPI app alerts carry no UTR

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await db.rpc("record_payment", { p_amount: amountText, p_utr: utr });
  if (error) {
    console.error(error);
    return reply(500, "database_error");
  }
  return reply(200, data);
});
