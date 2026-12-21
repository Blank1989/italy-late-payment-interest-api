# Italy/EU Late Payment Interest API

Statutory late-payment interest for commercial invoices under Italian
Legislative Decree 231/2002 (implementing EU Directive 2011/7/EU):
ECB reference rate in force on 1 January / 1 July **+ 8 percentage points**
(+12 for agri-food), simple daily interest (actual/365), split at half-year
boundaries, plus the **€40 fixed recovery sum**.

Part of the [EU & Italy Business APIs](https://github.com/Blank1989/eu-compliance-api-examples)
by Luca Bianchini — also available as an MCP tool for AI agents
([eu-italy-business-mcp](https://github.com/Blank1989/eu-italy-business-mcp))
and in the public [Postman workspace](https://www.postman.com/eu-italy-business-apis/eu-italy-business-apis/overview).

## Endpoints

| Endpoint | What it does |
|---|---|
| `GET /calculate?amount=10000&dueDate=2026-09-15&paidDate=2026-10-30` | Days late, per-semester interest breakdown, €40 recovery, total due. Add `&agriFood=true` for the +12 rate. |
| `GET /due-date?invoiceDate=2026-01-10&termsDays=30&endOfMonth=true` | Invoice due date from payment terms. |
| `GET /rates` | Half-yearly ECB reference and late-payment rates table. |
| `GET /health` | Status and endpoints. |

Example: a €10,000 invoice due 15 Sep 2026, paid 30 Oct 2026 (45 days late,
H2 2026 rate 10.40%) → interest €128.22 + €40 recovery = **€10,168.22** due.

Rates are updated every half-year from the MEF communications in Gazzetta
Ufficiale. Delays after the last published semester are computed at the last
known rate and flagged `provisional`.

## Use it

Subscribe on RapidAPI (free Basic plan, 500 requests/month):
https://rapidapi.com/bianchiniluka/api/italy-eu-late-payment-interest-api

```bash
curl "https://italy-eu-late-payment-interest-api.p.rapidapi.com/calculate?amount=10000&dueDate=2026-09-15&paidDate=2026-10-30" \
  -H "x-rapidapi-key: YOUR_RAPIDAPI_KEY" \
  -H "x-rapidapi-host: italy-eu-late-payment-interest-api.p.rapidapi.com"
```

Runs on Cloudflare Workers (free tier). `npm test` runs the unit tests.
Informational only, not legal advice.

