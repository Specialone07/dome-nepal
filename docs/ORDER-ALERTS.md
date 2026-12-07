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
| `CALLMEBOT_APIKEY` | key from CallMeBot (below), optional |
| `TELEGRAM_BOT_TOKEN` | token from @BotFather (below), optional |
| `TELEGRAM_CHAT_ID` | your Telegram chat id (below), optional |
| `FRONTEND_URL` | `https://dome-nepal-umber.vercel.app` (used for the admin link) |

Any alert whose variables are missing is skipped silently.

## Gmail App Password
1. Google Account -> Security -> turn on 2-Step Verification.
2. Search "App passwords" in the account page, create one named "Dome", copy the 16 characters.
3. Put it in `EMAIL_PASS` (spaces don't matter).

## WhatsApp (CallMeBot, free, one-time activation)
1. Save **+34 644 51 95 23** in the phone's contacts.
2. From the owner's WhatsApp send that contact: `I allow callmebot to send me messages`
3. It replies with an API key. Put it in `CALLMEBOT_APIKEY`.

CallMeBot is a third-party service: it receives the owner's number and each alert's text (customer name, phone, address).
If that is a concern, use Twilio / the Meta WhatsApp Cloud API instead.

## Telegram (recommended: instant setup, official API)
1. In Telegram open **@BotFather**, send `/newbot`, pick a name and a username ending in `bot`. It replies with a token -> `TELEGRAM_BOT_TOKEN`.
2. Open your new bot and press **Start** (send it any message, e.g. `hi`).
3. In a browser open `https://api.telegram.org/bot<TOKEN>/getUpdates` (put your token in place of `<TOKEN>`).
   Find `"chat":{"id":123456789` - that number is `TELEGRAM_CHAT_ID`.
