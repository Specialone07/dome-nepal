# New-order alerts (email + WhatsApp)

Every order placed on the website sends the shop owner an email and a WhatsApp message with the items, total,
payment method (FonePay orders include the transaction ID), customer phone/address and a link to the order in admin.
Alerts are best-effort: if one fails, the order is still saved and the failure is logged.

## Render environment variables (backend service -> Environment)

| Key | Value |
|---|---|
| `EMAIL_USER` | the Gmail address that sends the mail |
| `EMAIL_PASS` | a Gmail **App Password** (not the normal password) |
| `ADMIN_NOTIFY_EMAIL` | where owner alerts go |
| `ADMIN_NOTIFY_WHATSAPP` | owner WhatsApp number, e.g. `98XXXXXXXX` (977 is added automatically) |
| `WHATSAPP_TOKEN` | permanent access token from Meta (below) |
| `WHATSAPP_PHONE_NUMBER_ID` | Phone number ID from Meta's WhatsApp > API Setup page |
| `CALLMEBOT_APIKEY` | optional fallback, only used when the two Meta values are not set |
| `FRONTEND_URL` | `https://dome-nepal-umber.vercel.app` (used for the admin link) |

Any alert whose variables are missing is skipped silently.

## Gmail App Password
1. Google Account -> Security -> turn on 2-Step Verification.
2. Search "App passwords" in the account page, create one named "Dome", copy the 16 characters.
3. Put it in `EMAIL_PASS` (spaces don't matter).

## WhatsApp fallback: CallMeBot (unofficial, often slow to activate)
1. Save **+34 644 51 95 23** in the phone's contacts.
2. From the owner's WhatsApp send that contact: `I allow callmebot to send me messages`
3. It replies with an API key. Put it in `CALLMEBOT_APIKEY`.

CallMeBot is a third-party service: it receives the owner's number and each alert's text (customer name, phone, address).
If that is a concern, use Twilio / the Meta WhatsApp Cloud API instead.

## WhatsApp (recommended): Meta WhatsApp Cloud API
The alert is sent **from** a WhatsApp business number **to** `ADMIN_NOTIFY_WHATSAPP`. Meta's free test number is enough,
because alerts only go to the owner's own (verified) number.

1. **App**: developers.facebook.com -> My Apps -> Create app -> use case "Connect with customers through WhatsApp"
   -> pick the Dome business portfolio.
2. **API Setup** (WhatsApp -> API Setup): note the **Phone number ID** of the test number -> `WHATSAPP_PHONE_NUMBER_ID`.
   In "To", add the owner's number (+977...) and confirm the code WhatsApp sends.
3. **Template**: WhatsApp Manager -> Message templates -> Create -> category **Utility**, name `new_order_alert`,
   language **English** (`en`), body:

   ```
   New order {{1}} on the Dome website.
   Items: {{2}}
   Payment: {{3}}
   Customer: {{4}}
   Address: {{5}}
   Please open the admin panel to process it.
   ```
   Submit; utility templates are usually approved within minutes.
4. **Permanent token**: business.facebook.com -> Settings -> Users -> System users -> Add (Admin) ->
   Assign assets: the app (full control) and the WhatsApp account -> Generate token with
   `whatsapp_business_messaging` and `whatsapp_business_management`, expiry "Never" -> `WHATSAPP_TOKEN`.
   (The token on the API Setup page expires after 24 hours: fine for a first test only.)

If the template name or language differs, set `WHATSAPP_TEMPLATE` / `WHATSAPP_TEMPLATE_LANG`.
Test-number messages to verified recipients are free; on a real business number Meta charges a small per-message utility fee.
