# আনন্দকানন · লেখকের স্থানীয় পাঠাগার

Double-click start-author.bat or run `npm start` from this directory and open http://127.0.0.1:4173/. Stop with Ctrl+C. Use a trusted computer. Other local processes can reach the loopback server while it runs. Never forward this port or publish this directory.

Requires Node 20.12+, Python with cryptography, the local author reader, and the existing private volume settings. No npm packages are needed. Leave VNAI_KEY in .env. The default is gpt-6.2-sol. Only switch to VIBI_MODEL=gpt-6.3-sol in .env if Vibi lists it for this account. No other model is allowed. See [Vibi documentation](https://api.vibi.top/docs) and [supported models](https://api.vibi.top/api/pricing).

The main button ধারাবাহিক লেখা শুরু করুন starts continuous paid writing immediately. Press থামান to stop after the current chapter. Closing the tab does not stop the server. For one chapter use অন্যান্য বিকল্প. Open /reader separately to read, refreshing after each rebuild. Each request sends the outline and preceding excerpt to Vibi. A failed request can still incur charges.
The server checks headings, minimum section length and ending punctuation. Read and fact-check every draft. An existing incomplete file blocks generation until you finish it or move it aside privately. If the rebuild fails after saving, reload and retry the rebuild without a second generation. The public index and private reader are rebuilt locally. Do not upload source Markdown, .env, .author, or author-reader.html.

Run `npm test` for a temporary copy with a simulated response. No real key or paid request is needed.

The server calls Vibi /v1/responses directly with no tools. Reasoning defaults to low, matching the local Vibi CLI profile. Optionally set VIBI_REASONING_EFFORT in .env to low, medium or high if supported. No CLI session is started.

