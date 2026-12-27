# VaaniPay

**The noodles cost ₹250. The UPI request says ₹2,500.** VaaniPay catches the extra zero, blocks the payment and explains the difference aloud.

When the price and recipient match, VaaniPay tells you how much you can spend this week, what the payment would leave and who would receive the money. You can review the details by tapping or speaking in any of 11 languages.

**All payments are simulated.** The wallet, contacts and UPI Lite flow are fictional. VaaniPay has no connection to a bank or the UPI network.

[Run locally](#run-locally) · [Try the Gujarati demo](#try-the-gujarati-demo) · [Pay by voice](#pay-by-voice) · [Sarvam features](#sarvam-features) · [Watch the 15-second Hindi price check](https://drive.google.com/file/d/1pmieyZtZaFaH5YAL1o-73eGncWG9b8pV/view)

<p align="center">
  <img src="docs/checkout.png" width="31%" alt="The demo wallet has ₹3,500 available this week. Buying ₹3,000 shoes would leave ₹500.">
  <img src="docs/hindi.png" width="31%" alt="A Hindi warning blocks a ₹3,300 request for the ₹3,000 shoes.">
  <img src="docs/history.png" width="31%" alt="History separates ₹650 spent on groceries from ₹300 in extra charges declined.">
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

For speech and the assistant, add a [Sarvam key](https://indus.sarvam.ai/key-management) to a private `.env` beside `server.mjs`.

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

Checkout, recipient prompts, budget checks and spoken receipts support 11 languages.

English · हिन्दी · ગુજરાતી · मराठी · বাংলা · தமிழ் · తెలుగు · ಕನ್ನಡ · മലയാളം · ਪੰਜਾਬੀ · ଓଡ଼ିଆ

| Where | What happens |
| --- | --- |
| **Listen**, **Review purchase** and receipts | [Bulbul](voice.mjs) reads validated amounts, demo contact details and the payment outcome. The recorded demo uses Sarvam's latest TTS model. The public code defaults to Bulbul Flash. |
| **Pay by voice** | [Saaras](hearing.mjs) transcribes each turn. [Sarvam 105B](spoken-order.mjs) interprets the order. The app checks the confirmation phrase locally. |
| **Ask Vaani → Speak** | Saaras transcribes a clip of up to 25 seconds. Edit the text before tapping **Check**. |
| **Ask Vaani → Check** | [Sarvam 105B](advice.mjs) identifies a purchase or a question about the current checkout, available funds or all-time spending. **Compare answers** also requests Gemma 4 through Token Factory. Check amounts carefully, especially numbers spoken in words. |
| **Review purchase** in the assistant | [Prism](advice.mjs) suggests a category. Choose one yourself if the result is uncertain or conflicts with the interpreted purchase. |
| **Expense note** | [Dictate](hearing.mjs) turns speech into editable text. The note follows the draft into checkout and is stored locally with the resulting history entry. |
| **Scan receipt → Try sample receipt** | [Document AI](receipt.mjs) reads the [sample image](docs/sample-receipt.png). Check Cedar Lane Market, 26 December 2026 and ₹650. Use a demo PNG or JPEG up to 2 MiB. Receipt details are separate from the selected payment recipient. |
| **Translate** | [Mayura](translate.mjs) translates a generated budget explanation between English and Hindi. The original stays visible if verification fails. When a tighter weekly limit applies, the app uses local translations. |
| **History → Dub in Hindi** | [Content Studio](dub.mjs) dubs an English recap of the last seven days' paid total. The app checks the Hindi subtitles for the amount and demo label before playback. Dubbing takes extra credits and may take a few minutes. |
| **History → Copy for Cowork** | Copies a prompt with category totals, spending and declined extras. Paste it into Cowork manually. This action makes no external request. |

**Optional Voice Agents** requires a committed [Sarvam agent](https://docs.sarvam.ai/voice-agents/deploy/sdks/web) with a `checkout` input. Configure `SARVAM_VOICE_ORG_ID`, `SARVAM_VOICE_WORKSPACE_ID`, `SARVAM_VOICE_APP_ID` and `SARVAM_VOICE_API_KEY` in `.env`, then reload. **Ask Vaani → Talk to an agent** starts a browser call with the current simulated amounts, blocked status and language. The agent has no payment controls. This path has been tested with mocks only.

## Data and credits

Use synthetic data only. The language setting, weekly limit and ledger stay in browser storage. Sarvam processes the text, audio, receipt images and generated summaries you submit to its services. The recipient field is checked locally. Speech uses demo contact details and excludes unrecognized IDs. Keys stay on the server. Never include real credentials, account information or private receipts in a prompt or upload.

API calls can use credits. The server keeps the most recent speech clip in memory. The page reuses a pending or finished Hindi dub while the seven-day total stays the same. Reloading and requesting another dub can start another paid job.

## Tests

```sh
node --test
```

The tests use mocked provider responses and need no key. They cover the Monday reset, rent protection, exact budget exhaustion, recipient checks, voice commands, microphone cleanup, localized prompts, history, server routes and Sarvam clients.
