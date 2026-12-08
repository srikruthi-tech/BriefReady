# Start here

1. Unzip this file. You get a folder called `BriefReady`.
2. Copy your `.env.local` file from your OLD Brief_Ready folder into this new `BriefReady` folder.
   (It holds your Gemini key: LLM_PROVIDER, LLM_API_KEY, LLM_MODEL. Without it the app still opens, in scanner-only mode.)
3. In VS Code: File → Open Folder → choose the new `BriefReady` folder.
4. Open the terminal: Terminal → New Terminal. Then run these, one at a time:

       npm install
       npm test
       npm run dev

   - `npm install` takes 1-3 minutes the first time.
   - `npm test` should end with: pass 177, fail 0.
   - `npm run dev` keeps running. That's normal.
5. Open Chrome at http://localhost:3000

To stop: click in the terminal, press Ctrl + C.
To start again later: open the folder in VS Code and run `npm run dev`.

More: FRONTEND.md (how the app is built), CHANGES.md (what changed), hardcases/README.md (Gemini hard-case tests).
