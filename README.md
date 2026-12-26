# VaaniPay

**You agreed to ₹3,000. The payment request says ₹3,300. Would you catch it?**

VaaniPay catches the extra ₹300 before you tap Pay. It reads both amounts aloud in your language and blocks the simulated payment, even when you have enough money.

[**Watch the 15-second Hindi demo with sound**](https://drive.google.com/file/d/1pmieyZtZaFaH5YAL1o-73eGncWG9b8pV/view) · [Run locally](#run-locally) · [How speech works](#how-speech-works)

<p align="center">
  <img src="docs/checkout.png" width="31%" alt="English checkout. A ₹3,000 pair of shoes leaves ₹500 after rent.">
  <img src="docs/hindi.png" width="31%" alt="Hindi warning. The ₹3,300 request exceeds the agreed price by ₹300 and payment is disabled.">
  <img src="docs/history.png" width="31%" alt="History. The shoes were declined and only the ₹650 groceries were charged.">
</p>

Built for the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon#tracks) · **Save More Money**. This is a simulator with manually entered amounts. It has no connection to UPI or a bank and cannot move money.

## Run locally

Use Node.js 22.12 or newer. There are no packages to install.

```sh
git clone https://github.com/TatvagnaTandel/vaanipay-sarvam.git
cd vaanipay-sarvam
node server.mjs
```

Open [127.0.0.1:4397](http://127.0.0.1:4397). For audio, create a private `.env` beside `server.mjs` and add your [Sarvam API key](https://indus.sarvam.ai/key-management).

```dotenv
SARVAM_API_KEY=your_key_here
```

You can add the key while the server is running. Without it, the budget checks, transcript, simulated payments and history still work.

## Try it in a minute

Start with **₹8,000** in the demo wallet. With **₹4,500** set aside for rent, you can spend **₹3,500**.

1. Choose **Shoes** and turn on **Check UPI request**. Both amounts are editable. Leave them at ₹3,000 and ₹3,300.
2. Tap **Listen**. Switch to **हिन्दी** or **ગુજરાતી** and listen again. The payment stays blocked in every language.
3. Decline the request. The receipt still shows ₹8,000. Open **History** to see the declined request.

Try these amounts from a fresh wallet. **History → Reset demo** clears the local entries and restores the starting balance.

| Agreed | Requested | Result |
| ---: | ---: | --- |
| ₹3,000 | ₹3,300 | Blocked. The request is ₹300 too high, even though ₹200 would remain after rent. |
| ₹3,000 | ₹3,000 | Allowed. You would have ₹500 left after rent. |
| ₹4,000 | ₹4,000 | Blocked. The amounts match, but you would be ₹500 short on rent. |

Only completed simulated purchases reduce the wallet. Try groceries, dining, travel, electronics or clothing to see how one purchase affects the next.

## How speech works

The checkout, transcript and spoken feedback support **11 languages**.

English · हिन्दी · ગુજરાતી · मराठी · বাংলা · தமிழ் · తెలుగు · ಕನ್ನಡ · മലയാളം · ਪੰਜਾਬੀ · ଓଡ଼ିଆ

- [Budget checks](budget.mjs) compare the two amounts and calculate what would remain after rent. Any mismatch in either direction blocks payment.
- [Language templates](language.mjs) turn the result into the sentence shown on screen. The same amounts go into the spoken warning.
- When you tap **Listen**, the [local server](server.mjs) validates the purchase, rebuilds the sentence and sends it to [Sarvam text-to-speech](voice.mjs). The browser plays the returned WAV. Editing an amount stops the old clip.

The demo uses **Sarvam's latest TTS model**. This public build defaults to Bulbul Flash. If your account has another compatible model, set `SARVAM_TTS_MODEL` in `.env`. A 422 response from that model triggers a retry with Flash.

The key stays on the server. The language preference and transaction history stay in your browser. Generating new audio uses Sarvam credits. The server keeps the last successful clip in memory for replay.

## Tests

```sh
node --test
```

The tests cover spending limits, mismatched prices, saved history, language templates and the speech client. They use mocked API responses and need no key.

This hackathon build reworks the checkout idea from an earlier VaaniPay simulator. The multilingual payment check, rent calculation and spoken warning are implemented here.
