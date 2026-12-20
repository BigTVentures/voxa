# Voxa Local for Windows

Voxa Local turns speech into text on your Windows PC using Whisper. It starts in local mode every time. Groq is optional and requires your approval for each session. If local transcription fails, Voxa stays offline.

[Install Voxa Local](#install-voxa-local) · [Set up Whisper](#set-up-offline-dictation) · [Start at sign-in](#start-voxa-when-you-sign-in-to-windows) · [Build from source](#build-and-test)

## Install Voxa Local

Use **64-bit Windows**. This fork of [Voxa](https://github.com/bennettc1213/voxa) uses a portable ZIP. You only need Node.js if you build it yourself.

1. Start with the Windows application ZIP, such as `Voxa-Local-1.2.0-beta.1-x64.zip`. If you only have the GitHub source ZIP or a checkout, [build the app first](#build-and-test).
2. In File Explorer, right-click the application ZIP and choose **Extract All**. Pick a permanent folder such as `%LOCALAPPDATA%\Programs\Voxa Local`. Keep the entire folder together, including `resources` and the DLLs.
3. Open **Voxa Local.exe** from the extracted folder. If you already have an extracted copy, you can open it directly.

This development build is unsigned. If Windows blocks the app or its keyboard helper, leave Windows protections enabled and use a trusted signed build when available.

## Set up offline dictation

The Windows ZIP contains the app. You also need the Whisper program and a speech model. **If you already have a Whisper folder with both files, skip to step 3.**

1. Download [whisper-bin-x64.zip from whisper.cpp build b5907](https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip) and extract it to a permanent folder. Keep `Release\whisper-cli.exe` with its DLLs. Only choose an executable you trust because it runs under your account and receives your recordings.
2. Download the [tiny English model](https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en.bin) and save it in your Whisper folder. For other languages, choose a [multilingual GGML model](https://github.com/ggml-org/whisper.cpp/tree/master/models).
3. In Voxa, open **Settings → Choose local Whisper and model**. Select `whisper-cli.exe` first, then the model file (`ggml-tiny.en.bin` or `tiny.en.bin` for the tested English model). Review the paths and confirm. Choose a matching **Language** and **Microphone**.
4. On **Home**, click the microphone, speak a sentence, then click again. Look for your words on screen or in **History**. Recordings stop after ten minutes.

To dictate from another app, hold **Left Ctrl + Left Alt** while speaking and release to finish. You can change the talk key in **Settings**. Auto-paste and hands-free recording are off by default. To try automatic paste, enable **Paste hotkey dictation into the original window using the Windows clipboard** and test in Notepad. Keep the same window active until the text appears. Voxa leaves pressing Enter to you.

## Start Voxa when you sign in to Windows

Windows can open Voxa automatically for your account after you sign in. This works after a restart as well. Set up Whisper once before adding the shortcut.

1. Press **Windows key + R**, type `shell:startup`, and press **Enter**. File Explorer opens your personal Startup folder.
2. Right-click an empty area in that folder and choose **New → Shortcut**.
3. Select **Browse**, find the extracted **Voxa Local.exe**, and choose **OK → Next**. Name the shortcut **Voxa Local** and select **Finish**. Leave the executable in its installation folder.
4. To test without restarting, right-click the Voxa tray icon and choose **Quit**, then double-click the new shortcut. At your next sign-in, check that Voxa opens automatically.

Closing the window keeps Voxa running in the system tray. **Quit** stops it for the current session. To stop automatic launch, open `shell:startup` again and delete only the **Voxa Local** shortcut.

If Voxa fails to start, check the shortcut’s **Properties → Target** and make sure **Voxa Local** is enabled in **Task Manager → Startup apps** if listed. Recreate the shortcut if you move the app. If you move the Whisper files, select them again in Settings. See [Microsoft’s Windows startup guide](https://support.microsoft.com/en-us/windows/experience/startup-boot/configure-startup-applications-in-windows).

## Build and test

Use Windows x64 with [Node.js 24](https://nodejs.org/), Git, Windows `tar.exe` and the .NET Framework 4.x C# compiler. For a fresh checkout of this fork, open PowerShell and run the following commands.

```powershell
git clone --branch hardening/local-first --single-branch https://github.com/BigTVentures/voxa.git
cd voxa
```

From the repository directory on `hardening/local-first`, run these commands.

```powershell
npm.cmd ci --ignore-scripts
npm.cmd test
npm.cmd run smoke
npm.cmd run dist
```

The smoke check uses synthetic audio and a temporary profile. The build downloads the pinned Electron runtime if needed, compiles the Windows keyboard helper and writes the portable ZIP to `dist`. [Extract that ZIP](#install-voxa-local) for everyday use and automatic startup. For development, run `npm.cmd start`.

### Windows integration checks

The fork's [Windows runtime workflow](.github/workflows/windows.yml) runs on pushes to `hardening/local-first` with read-only repository access. It verifies the downloaded [whisper.cpp](https://github.com/ggml-org/whisper.cpp/releases/tag/b5907) archive, [tiny.en model](https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-tiny.en.bin) and public speech sample before use. It tests local dictation through the microphone button, cancellation, the keyboard helper startup, Windows encryption and the extracted application. It uses a simulated microphone and dummy cloud credentials. It does not publish, sign, or contact Groq.

Before releasing, check a physical microphone and the talk key on a Windows desktop. In a scratch document, verify opt-in paste, then change focus while processing and confirm the other window receives no text. Check both approval and cancellation for any selected text with a dedicated test account and non-sensitive input.

## Data and consent

- Audio travels in memory through standard input to whisper.cpp, or over HTTPS to Groq when enabled. Voxa creates no recording or prompt files. Trust the CLI you select, since it runs independently.
- **Optional cloud transcription** requires a key and confirmation. Audio-only mode sends audio and the language setting. Text processing is a separate checkbox. It can send transcripts, expanded snippets, dictionary terms and style instructions for cleanup. Review [Groq's data controls](https://console.groq.com/docs/your-data) before enabling.
- Command Mode requires Groq text processing. With the talk key, say “Hey Voxa” and an instruction. Voxa uses the clipboard to copy selected text before asking for permission to send it. Cancel to keep the selection out of the request. The clipboard can change even if you cancel. Windows clipboard history or sync can retain copied text.
- Return to local mode or quit from the tray to forget the Groq key. Closing the window only hides it. The key listener stays active while configured. Clean and Raw work locally. Advanced styles require Groq text processing.
- History is held in memory unless you opt into encrypted history. Preferences, dictionary, snippets, recent usage times and any enabled history are encrypted using Electron safeStorage under the current Windows account. This does not protect against other programs running as you. Disable history persistence or clear history to replace the saved history on the next successful save.
- The original app's `%USERPROFILE%\.voxa` folder is never imported or erased. If you used that app, review its old recordings and credentials separately and rotate any previously stored Groq key.
