# Ananda Kanan Pay · private Android preview

Transfer AnandaKanan.apk to your own Android 8+ test phone and open it to install. Use only the locally built package. Practice inbox runs offline without permissions. Try the delayed receipt button and reset. The five examples are generated in memory and never enter the Sheet. This is a preview signing key, unsuitable for release.

## Later Google setup

1. In a new standalone Apps Script project under the organizer account, copy Code.gs and create index.html from campaign/index.html. Keep editor access private.
2. In Project Settings > Script properties set prices to a JSON object with the actual volume labels and integer prices in poisha. Example only: {"Volume 1":10000} means BDT 100. Do not change prices while orders await import.
3. Run setup_ once from the editor, authorize, and open the Form and Sheet links in the execution log. Keep the Sheet private, disable response summaries and response editing, and review responder access. The receiver property is the private device key. Never share it in chat or commit it.
4. For a controlled integration test with synthetic submissions only, deploy as a web app running as owner with Anyone access if permitted. This exposes the aggregate map and Form link publicly. The phone's POST endpoint checks the receiver key. Do not publish if the map must remain private. The owner-only deployment cannot serve the Android client.
5. Choose Connect payment sheet and enter the deployment URL ending in /exec and the receiver key. Disconnect forgets the key on the device. Replace the receiver property with a new long random secret to revoke access. Use a locked test device. The preview stores the key in app-private preferences.
6. Submit a test form. The phone polls once a minute while the connected inbox is open. Reopen Connect after a restart. Payments is an append-only history keyed by order. A correction creates a new pending row. Confirm independently in the provider account before manual approval. The campaign counts all form submissions.

SMS permission is optional and Android may restrict it. No SMS arrival listener is installed. Matching checks the English templates in MatchTest.java, not confirmed provider formats. Unknown messages stay pending. The sender label can be forged. No real payment is automatically approved. This version does not grant book access. Do not rely on this preview for live settlement.

## Windows build and checks

Run from payment with JDK 21 and Android SDK 36 installed in the default location.

    .\build.ps1
    javac -d out/test src/main/java/org/anandakanan/payments/Match.java MatchTest.java
    java -ea -cp out/test org.anandakanan.payments.MatchTest
    node test.mjs
    node ../campaign/test.mjs

