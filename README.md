# Voxa Local for Windows

Local-first fork of [Voxa](https://github.com/bennettc1213/voxa). Each launch starts with local Whisper. You can enable Groq for one session in Settings. A failed local transcription never switches to the cloud.

## Build and test

Use Windows x64 with Node.js 24, Windows tar.exe and the .NET Framework 4.x C# compiler. From the repository directory run these commands in order.

```powershell
npm ci --ignore-scripts
npm test
npm run smoke
npm run dist
```

The smoke check uses synthetic audio and a temporary profile in dist. The build downloads pinned Electron if needed, compiles the Windows key helper and writes a portable ZIP in dist. Extract the whole archive before opening **Voxa Local.exe**. For development, use `npm start`. Builds are unsigned. If Windows blocks the runtime or helper, keep those protections enabled and use a trusted signed build when available.

### Windows integration checks

The fork's [Windows runtime workflow](.github/workflows/windows.yml) runs on pushes to `hardening/local-first` with read-only repository access. It verifies the downloaded [whisper.cpp](https://github.com/ggml-org/whisper.cpp/releases/tag/b5907) archive, [tiny.en model](https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-tiny.en.bin) and public speech sample before use. It tests local dictation through the microphone button, cancellation, the keyboard helper startup, Windows encryption and the extracted application. It uses a simulated microphone and dummy cloud credentials. It does not publish, sign, or contact Groq.

Before releasing, check a physical microphone and the talk key on a Windows desktop. In a scratch document, verify opt-in paste, then change focus while processing and confirm the other window receives no text. Check both approval and cancellation for any selected text with a dedicated test account and non-sensitive input.

## Set up offline dictation

1. Obtain [whisper.cpp](https://github.com/ggml-org/whisper.cpp/releases) and a compatible [GGML model](https://github.com/ggml-org/whisper.cpp/tree/master/models). They are separate downloads. Keep the CLI libraries next to the executable.
2. Open **Settings → Choose local Whisper and model**. Select a trusted `whisper-cli.exe` and a local `.bin` model. Review both paths. This executable will run as your Windows user and will receive your recordings.
3. Choose a language supported by the model. Click the microphone to start and stop. For dictation from other windows, hold left Ctrl and left Alt, or set a different talk key. Recordings stop after ten minutes.
4. Use **History** to copy the result. Auto-paste and hands-free mode are off by default. Enable them separately in **Settings** if desired. Auto-paste uses the Windows clipboard and the helper checks the foreground window. Always review text before submitting it. Voxa no longer presses Enter automatically.

## Data and consent

- Audio travels in memory through standard input to whisper.cpp, or over HTTPS to Groq when enabled. Voxa creates no recording or prompt files. Trust the CLI you select, since it runs independently.
- **Optional cloud transcription** requires a key and confirmation. Audio-only mode sends audio and the language setting. Text processing is a separate checkbox. It can send transcripts, expanded snippets, dictionary terms and style instructions for cleanup. Review [Groq's data controls](https://console.groq.com/docs/your-data) before enabling.
- Command Mode requires Groq text processing. With the talk key, say “Hey Voxa” and an instruction. Voxa uses the clipboard to copy selected text before asking for permission to send it. Cancel to keep the selection out of the request. The clipboard can change even if you cancel. Windows clipboard history or sync can retain copied text.
- Return to local mode or quit from the tray to forget the Groq key. Closing the window only hides it. The key listener stays active while configured. Clean and Raw work locally. Advanced styles require Groq text processing.
- History is held in memory unless you opt into encrypted history. Preferences, dictionary, snippets, recent usage times and any enabled history are encrypted using Electron safeStorage under the current Windows account. This does not protect against other programs running as you. Disable history persistence or clear history to replace the saved history on the next successful save.
- The original app's `%USERPROFILE%\.voxa` folder is never imported or erased. If you used that app, review its old recordings and credentials separately and rotate any previously stored Groq key.
