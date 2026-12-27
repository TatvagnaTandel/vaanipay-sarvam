# VaaniPay

**The noodles cost ₹250. The UPI request says ₹2,500.** VaaniPay catches the extra zero, blocks the payment and explains the difference aloud.

When the price and recipient match, VaaniPay tells you how much you can spend this week, what the payment would leave and who would receive the money. You can review the details by tapping or speaking in any of 11 languages.

**All payments are simulated.** The wallet, contacts and UPI Lite flow are fictional. VaaniPay has no connection to a bank or the UPI network.

[Run locally](#run-locally) · [Try the Gujarati demo](#try-the-gujarati-demo) · [Pay by voice](#pay-by-voice) · [Sarvam features](#sarvam-features) · [Watch the 15-second Hindi price check](https://drive.google.com/file/d/1pmieyZtZaFaH5YAL1o-73eGncWG9b8pV/view)

<p align="center">
  <img src="docs/checkout.png" width="31%" alt="The demo wallet has ₹3,500 available this week. Buying ₹3,000 shoes would leave ₹500.">
  <img src="docs/hindi.png" width="31%" alt="A Hindi warning blocks a ₹3,300 request for the ₹3,000 shoes.">
  <img src="docs/history.png" width="31%" alt="History shows ₹650 paid, ₹300 in declined extras and a Cowork tip to compare the request with the agreed price.">
</p>

Built for the **Save More Money** track of the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon#tracks). This project revisits the checkout idea from an earlier VaaniPay simulator.

## Run locally

Use Node.js 22.12 or newer. There are no packages to install.

```sh
git clone https://github.com/TatvagnaTandel/vaanipay-sarvam.git
cd vaanipay-sarvam
node server.mjs
```

Open [127.0.0.1:4397](http://127.0.0.1:4397). You can try the [price and recipient checks](#try-the-recipient-check), weekly budget, written prompts, manual checkout and history without an API key.

For speech and the assistant, copy [`.env.example`](.env.example) to a private `.env` beside `server.mjs` and add your [Sarvam key](https://indus.sarvam.ai/key-management). The [two private agents](#private-demo-agents) have additional settings.

```dotenv
SARVAM_API_KEY=your_key_here
```

The server reads the file on each request. Environment variables take precedence. Keep the server on loopback. It has no user accounts or shared usage limits. Voice input requires microphone permission.

## Try the Gujarati demo

Start with an empty history and the default ₹3,500 weekly budget. Leave **Check UPI request** off.

1. Select **Shoes** at ₹3,000. Tap **Review purchase**, **Confirm demo payment**, then **Done**. After reserving ₹4,500 for rent, you have ₹500 left to spend.
2. Switch to **ગુજરાતી**. Tap **બોલીને પેમેન્ટ કરો**, allow microphone access and wait for the tone. Say **“રિયાને 250 રૂપિયા મોકલો”** (send ₹250 to Riya).
3. Listen for ₹500 available this week, ₹250 after payment and the spelled-out ID `riya@demo`. VaaniPay asks **“રિયા શાહને 250 રૂપિયા મોકલું?”** (shall I send ₹250 to Riya Shah?).
4. After the next tone, say **“પેમેન્ટ કન્ફર્મ”** to record the demo payment or **“રદ કરો”** to cancel. A successful payment leaves ₹4,750 in the wallet and ₹250 available this week.

<p align="center">
  <img src="docs/gujarati-confirmation.png" width="36%" alt="Gujarati voice review shows ₹500 available, ₹250 to Riya Shah at riya@demo and ₹250 after payment.">
  <img src="docs/gujarati-receipt.png" width="36%" alt="Gujarati UPI Lite demo receipt confirms one ₹250 payment and ₹250 left this week.">
</p>

## Try the weekly budget

Tap **Weekly budget** in the wallet to set a limit from ₹1 to ₹3,500. The editor shows spending so far, the money left after rent and the amount you can still spend. Only completed demo payments count. Both tap and voice checkout use the lower of the remaining weekly allowance and the wallet balance after rent.

For example, after buying the ₹3,000 shoes, lower the limit to ₹3,200. You still have ₹500 after rent, but only ₹200 left in the weekly budget. A ₹250 payment is now ₹50 over budget. It is blocked before confirmation.

The spending counter resets every Monday at midnight in India. The balance and saved limit carry over. **History** shows a separate rolling seven-day recap. **History → Reset demo** clears the local entries and restores ₹8,000. It keeps your chosen weekly limit.

## Pay by voice

Tap **Pay by voice** and wait for the tone before each reply. Use fictional details and never speak a PIN.

1. Ask “How much can I spend?” or “How much have I spent?” You can also go straight to a transfer.
2. Say “Pay Riya 250 rupees.” Check the weekly amounts, recipient and spelled-out ID. The other demo contacts are Aman Patel and Neha Rao.
3. Say **“I confirm this payment”** or **“Cancel”**. You can check a completed transfer in **History**.

The UPI Lite demo draws from the same wallet. Each session allows up to three questions or commands and one payment attempt of ₹1 to ₹1,000. When **Check UPI request** is on, the spoken recipient and amount must match the selected contact, agreed price and requested amount.

The [voice flow](voice-pay.mjs) sends short recordings to Saaras. Sarvam 105B interprets the initial command. [Local checks](spoken-order.mjs) verify the name and amount against the transcript. VaaniPay reads back the details, then listens for a separate [confirmation or cancellation phrase](lite-copy.mjs). An unclear reply, a changed checkout, leaving the tab or a confirmation received more than 30 seconds after readback stops the transfer. Speech recognition can make mistakes and cannot verify who spoke.

## Try the recipient check

Start with an empty history and the default weekly budget.

1. Select **Shoes** at ₹3,000. Open **Check recipient**, choose **Try a lookalike**, then **Check recipient**. The ID `r1ya@demo` differs from Riya’s saved ID `riya@demo`, so payment is blocked.
2. Reopen **Check recipient** and choose **Use contact ID**, then **Check recipient**. Tap **Review purchase** to hear the budget, recipient and ID. Choose **Cancel** to keep the full ₹8,000.
3. Turn on **Check UPI request**. Tap **Listen** to hear the difference between ₹3,000 and ₹3,300. Decline it. The ₹300 extra appears separately from spending in **History**.

Manual checkout requires a tap on **Confirm demo payment**. The app compares the requested ID with the selected fictional contact, ignoring letter case. It blocks unknown IDs, invalid formats and IDs belonging to other contacts.

**A match cannot establish that a real ID is safe.** VaaniPay cannot verify a bank beneficiary or query a fraud database. The [I4C suspect repository](https://cybercrime.gov.in/Webform/suspect_search_repository.aspx) opens separately for a manual lookup. VaaniPay does not send the entered ID to I4C.

## Check a purchase

Enter whole rupees from ₹1 to ₹99,999. These examples use a fresh ₹8,000 wallet, ₹4,500 reserved for rent and the default weekly budget.

| Agreed | Requested | Result for a matching recipient |
| ---: | ---: | --- |
| ₹3,000 | ₹3,300 | Blocked. The request is ₹300 higher, even though ₹200 would remain after rent. |
| ₹3,000 | ₹3,000 | Ready for review. You would have ₹500 left this week. |
| ₹4,000 | ₹4,000 | Blocked. You would be ₹500 short on rent. |

Both higher and lower requests are blocked. [Budget calculations](budget.mjs) run locally. A model can suggest how to interpret a question, but it cannot change your balance or approve a payment.

To hear the wallet warn you, leave **Check UPI request** off, enter ₹4,000 and press Enter. Use **Listen** if your browser blocks autoplay. The public speech model uses the wallet speaker without the emotion tag.

## Sarvam features

Checkout, recipient prompts, budget checks and spoken receipts support 11 languages. Each of the hackathon's 11 product entries has a role in the prototype.

English · हिन्दी · ગુજરાતી · मराठी · বাংলা · தமிழ் · తెలుగు · ಕನ್ನಡ · മലയാളം · ਪੰਜਾਬੀ · ଓଡ଼ିଆ

| Where | What happens |
| --- | --- |
| **Listen**, **Review purchase** and receipts | [Bulbul](voice.mjs) reads validated amounts, demo contact details and the payment outcome. The recorded demo uses Sarvam's latest TTS model. The public code defaults to Bulbul Flash. |
| **Pay by voice** and **Ask Vaani → Speak** | [Saaras](hearing.mjs) transcribes the payment turns or a question of up to 25 seconds. You can edit a question before tapping **Check**. |
| **Ask Vaani → Check** | [Sarvam 105B](advice.mjs) identifies purchases and spending questions. It also interprets [spoken payment orders](spoken-order.mjs). The app checks the amounts and confirmation phrase locally. |
| **Ask Vaani → Compare answers** | [Token Factory](advice.mjs) runs Gemma 4 alongside 105B. Try the shoes example and compare the two readings of ₹3,000 and ₹3,300. |
| **Review purchase** in the assistant | [Sarvam Prism](advice.mjs) suggests a category from the submitted text or receipt merchant. Choose one yourself if the result is uncertain or conflicts with the interpreted purchase. |
| **Expense note** | [Dictate](hearing.mjs) turns speech into editable text. The note follows the draft into checkout and is stored locally with the resulting history entry. |
| **Scan receipt → Try sample receipt** | [Document AI](receipt.mjs) extracts Cedar Lane Market, 26 December 2026 and ₹650 from the [sample receipt](docs/sample-receipt.png). Extraction uses `en-IN`. Use a demo PNG or JPEG up to 2 MiB. A receipt never selects a recipient. |
| **Translate** | [Sarvam Translate and Mayura](translate.mjs) translate a generated explanation. Hindi checkout uses Mayura for English output. Other languages use an English source and Sarvam Translate for Hindi output. The app verifies amounts and payment status, keeps the original visible and uses local wording for a tighter weekly cap. |
| **Ask Vaani → Talk to an agent** | [Voice Agents](call.mjs) explains the current checkout in a live browser conversation. Ask what you would have left or why a payment is blocked. This agent has no payment controls. |
| **History → Dub in Hindi** | [Content Studio](dub.mjs) dubs an English recap of the last seven days' paid total. The app checks the Hindi subtitles for the amount and demo label before playback. Dubbing takes extra credits and may take a few minutes. |
| **History → Ask Cowork** | [Cowork](cowork.mjs) reviews seven-day totals and selects a tip in your language. VaaniPay verifies every returned figure and checks the tip against the supplied options. **Copy for Cowork** also works offline and lets you review the prompt before pasting it yourself. |

## Private demo agents

These two controls appear independently after you configure their settings and reload the page. Both were tested with live Sarvam services in English and Gujarati using synthetic examples. Neither agent can change the ledger.

### Talk to an agent

1. Create a private [Voice Agent](https://docs.sarvam.ai/voice-agents/deploy/sdks/web) with a string input named `checkout`. Include it in the model context and reference the variable in the instructions. Allow the checkout languages you want to test. Leave external tools and telephone routing off.
2. Tell the agent to explain the supplied demo snapshot in the selected language. Treat `price` as the agreed price, `cost` as the requested amount and `blocked` as final. Explain the weekly balance and any mismatch. Never request a PIN, authorize a payment or say a transfer occurred.
3. Commit a private agent version in Sarvam. Add `SARVAM_VOICE_ORG_ID`, `SARVAM_VOICE_WORKSPACE_ID`, `SARVAM_VOICE_APP_ID` and a dedicated [Voice Agents API key](https://docs.sarvam.ai/voice-agents/settings/api-key) as `SARVAM_VOICE_API_KEY` in `.env`.

Try a ₹250 purchase with ₹500 left this week. Ask “How much would I have left?” The screen shows ₹250 after payment. **Stop** ends the conversation. Use **Pay by voice** separately to make a simulated payment.

### Ask Cowork

1. Create a private [Cowork](https://indus.sarvam.ai/indus) agent with all tools and connectors off. Give it these instructions.

   > Use only the latest demo recap. Return plain JSON with exactly total, declined, categories and tip. Copy every number and category key unchanged. If declined is positive, copy the last supplied tip. Otherwise copy the most useful tip from the supplied choices. Use no tools.

2. Start a dedicated chat in its Playground. Use the [Sarvam CLI](https://docs.sarvam.ai/managed-agents/cli/commands#agents-made-in-the-cowork-app) signed in as the owner to find it with `sarvam agents list` and `sarvam agents sessions list <agent>`. Put the **session ID** in `SARVAM_COWORK_SESSION_ID` alongside `SARVAM_API_KEY`. VaaniPay continues this private chat.
3. Decline a ₹3,300 request for ₹3,000 shoes and pay ₹650 for groceries. Open **History → Ask Cowork**. Check that spending stays at ₹650, declined extras stay at ₹300 and the suggestion appears beneath the totals.

## Data and credits

Use synthetic data only. The language setting, weekly limit and ledger stay in browser storage. Keys stay on the server. Never enter real credentials, account information or private receipts.

- Sarvam processes recordings, speech prompts, receipt images and generated summaries when you use those tools. **Check** sends the submitted question or note to 105B and Prism, and to Gemma 4 if you select comparison. Scanned merchant names also go to Prism.
- The app checks the recipient field locally. Speech uses fictional contacts and excludes unrecognized IDs. The [server](samvaad.mjs) signs a single-use WebSocket URL for Voice Agents. The browser sends the selected language, simulated checkout figures, recipient check result, blocked status and microphone audio. Closing the dialog or hiding the tab stops the microphone.
- **Ask Cowork** sends the language, aggregate amounts and preset tips. It excludes individual transactions, notes and recipient IDs. The dedicated [Cowork session](https://docs.sarvam.ai/managed-agents/features/sessions-and-history) retains previous turns and accepts one at a time. Use it for one demo user only. **Reset demo** clears local entries only.

API calls can use credits. The server keeps the most recent speech clip in memory. The page reuses a pending or finished Hindi dub while the seven-day total stays the same. Reloading and requesting another dub can start another paid job.

## Tests

```sh
node --test
```

The tests use mocked provider responses and need no key. They cover the Monday reset, rent protection, recipient checks, voice commands, browser audio cleanup, localized prompts, history, translation checks, aggregate-only Cowork requests, cancellation and server routes.
