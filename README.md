# Voxa Local for Windows

Voxa Local turns speech into text on your Windows PC using Whisper. It starts in local mode every time. Groq is optional and requires your approval for each session. If local transcription fails, Voxa stays offline.

[Install Voxa Local](#install-voxa-local) · [Set up Whisper](#set-up-offline-dictation) · [Start at sign-in](#start-voxa-when-you-sign-in-to-windows) · [Build from source](#build-and-test)

## Install Voxa Local

1. Download **Voxa-Local-1.3.0-beta.1-Setup-x64.exe** from the [GitHub prerelease](https://github.com/BigTVentures/voxa/releases/tag/v1.3.0-beta.1). Choose the setup executable under Assets. The source archives are for developers.
2. Quit any previous copy from its tray icon. Run Setup on Windows x64. It installs for the current account, adds a Start menu shortcut, and registers Voxa Local under **Settings → Apps → Installed apps**. Opening Voxa after setup and creating a desktop shortcut are optional. Startup at sign-in is off by default.
3. Open **Voxa Local** from Start. The installer includes whisper.cpp b5907 and the English tiny.en model. No Node.js, API key or separate download is needed for English dictation. A valid model you chose earlier takes precedence.

This beta is unsigned. Leave Windows protections enabled if Windows blocks Setup, the app or its keyboard helper. For an integrity check, compare the output of `Get-FileHash .\Voxa-Local-1.3.0-beta.1-Setup-x64.exe` with the published SHA256SUMS.txt.

### Uninstall

Save open documents, then right-click the tray icon and select **Quit**. Open **Windows Settings → Apps → Installed apps → Voxa Local → Uninstall**. This removes the installed application, bundled speech engine, bundled model and installer-created shortcuts. Personal documents and preferences under `%APPDATA%\Voxa Local` remain. Remove any sign-in shortcut you created manually. Older portable copies are separate and can be removed by recycling their extracted app folders after quitting them.

## Dictate a document

1. Open **Documents**. Start with a blank page or open an existing UTF-8 Markdown or text file (up to 32 MB).
2. Click **Dictate**, speak, and click **Stop**. You can also hold the talk key while this tab has focus. Each recording appends to the same transcript. The engine label shows whether local Whisper or cloud audio transcription is active.
3. Longer recordings add paragraphs near pauses after about 40 seconds or at 60 seconds. Stop and resume as often as you like. A single Documents recording stops after one hour, or sooner if transcription falls behind. Escape cancels outstanding segments. Text already appended stays in the editor. Check sentence breaks near segment boundaries.
4. Click **Format notes** below the transcript to create a separate, editable Markdown outline offline. This keeps headings, groups sentences into bullets, and recognizes questions and common English phrases such as “We decided” and “Action item” for decision and task sections. Review the grouping and choose **Save result as…**.
5. Edit the original text or add Markdown headings, bullets and tasks. Choose **Save as…** to write a plain UTF-8 `.md` or `.txt` file. Save often. Documents stay in memory until you save them and are separate from History and automatic paste. Quitting prompts you about unsaved edits. A crash or power loss can lose them.

### Source and Reading views (Beta 2)

Use the **Source / Reading** switch above either the transcript or the result. **Source** edits the raw Markdown. **Reading** displays headings, lists, checkboxes, quotes, code and tables. New summaries, formatted notes and opened Markdown files start in Reading view. The two switches work independently.

Switching views is local and never calls Groq. Copy and Save always use the original Markdown. In Reading view, links and images display as text, HTML is escaped, and tasks are read-only. Switch to Source to change a task marker or edit the text.

### Optional AI summary or structured Markdown

Expand **AI summary & structured Markdown**, enter your own Groq API key and choose **Summarize** or **Structure as Markdown**. Review the confirmation before sending the entire transcript. This request is separate from speech settings. You can keep all audio local. Voxa clears the key field on submission and does not save the key. Each new document request needs a key and approval.

Up to 500,000 characters are processed in parts. Long summaries can use additional requests to consolidate sections. Provider charges and rate limits can apply. Cancelling stops further processing but cannot recall data already sent. Review the separate editable result and use **Save result as…** with a different name to keep both files. AI can omit details or make mistakes.

## Set up offline dictation

The installer already includes English dictation. Use these steps for a developer ZIP, a different model, or a custom Whisper installation. **If you already have a Whisper folder with both files, skip to step 3.**

1. Download [whisper-bin-x64.zip from whisper.cpp build b5907](https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip) and extract it to a permanent folder. Keep `Release\whisper-cli.exe` with its DLLs. Only choose an executable you trust because it runs under your account and receives your recordings.
2. Download the [tiny English model](https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en.bin) and save it in your Whisper folder. For other languages, choose a [multilingual GGML model](https://github.com/ggml-org/whisper.cpp/tree/master/models).
3. In Voxa, open **Settings → Choose local Whisper and model**. Select `whisper-cli.exe` first, then the model file (`ggml-tiny.en.bin` or `tiny.en.bin` for the tested English model). Review the paths and confirm. Choose a matching **Language** and **Microphone**.
4. On **Home**, click the microphone, speak a sentence, then click again. Look for your words on screen or in **History**. Home recordings stop after ten minutes.

To dictate from another app, hold **Left Ctrl + Left Alt** while speaking and release to finish. You can change the talk key in **Settings**. Auto-paste and hands-free recording are off by default. To try automatic paste, enable **Paste hotkey dictation into the original window using the Windows clipboard** and test in Notepad. Keep the same window active until the text appears. Voxa leaves pressing Enter to you.

## Start Voxa when you sign in to Windows

Windows can open Voxa automatically for your account after you sign in. This works after a restart as well. Set up Whisper once before adding the shortcut.

1. Press **Windows key + R**, type `shell:startup`, and press **Enter**. File Explorer opens your personal Startup folder.
2. Right-click an empty area in that folder and choose **New → Shortcut**.
3. Select **Browse**, find **Voxa Local.exe** in `%LOCALAPPDATA%\Programs\Voxa Local`, and choose **OK → Next**. Name the shortcut **Voxa Local** and select **Finish**. Leave the executable in its installation folder.
4. To test without restarting, right-click the Voxa tray icon and choose **Quit**, then double-click the new shortcut. At your next sign-in, check that Voxa opens automatically.

Closing the window keeps Voxa running in the system tray. **Quit** stops it for the current session. To stop automatic launch, open `shell:startup` again and delete only the **Voxa Local** shortcut.

If Voxa fails to start, check the shortcut’s **Properties → Target** and make sure **Voxa Local** is enabled in **Task Manager → Startup apps** if listed. Recreate the shortcut if you move the app. If you move the Whisper files, select them again in Settings. See [Microsoft’s Windows startup guide](https://support.microsoft.com/en-us/windows/experience/startup-boot/configure-startup-applications-in-windows).

## Build and test

Use Windows x64 with [Node.js 24](https://nodejs.org/), Git, Windows `tar.exe` and the .NET Framework 4.x C# compiler. From the local project directory, run these commands. Beta 2 is available on the development branch `release/1.3.0-beta.2`. The public Beta 1 installer does not include the reading switch.

```powershell
npm.cmd ci --ignore-scripts
npm.cmd test
npm.cmd run smoke
npm.cmd run dist
```

The smoke check uses synthetic audio and a temporary profile. The build downloads the pinned Electron runtime if needed, compiles the Windows keyboard helper and writes the portable ZIP to `dist`. Extract the entire developer ZIP to run the portable app. It does not include Whisper or an uninstaller. For development, run `npm.cmd start`.

To build the standalone offline ZIP, run `./build/installer.ps1 -WhisperDirectory <folder> -PortableOnly` after the developer ZIP build. Use a fresh staging directory. The folder must contain the pinned `whisper.zip` and `tiny.en.bin` inputs listed in the Windows workflow.

### Windows code signing

For a signed installer, pass `-SignToolCommand` to `build/installer.ps1` along with the compiler and Whisper folder. Supply a trusted, preconfigured [Inno Setup SignTool command](https://jrsoftware.org/inno-setup/documentation/topic_setup_signtool.htm) with the literal `$f` file placeholder. The signing tool must have access to a trusted code-signing identity. Use a hardware key or a credential provider and keep secrets out of command arguments and logs.

Inno signs the setup engine, uninstaller and outer installer, plus unsigned staged EXE and DLL files. The build checks Authenticode status and writes signed builds to individual `dist/signed-*` folders. Confirm the build completed successfully before distributing anything. Signing only the final EXE can leave the temporary engine unsigned. Omitting the signing command produces an unsigned development build. Keep Windows protections enabled if a build is blocked.

### Windows integration checks

The fork's [Windows runtime workflow](.github/workflows/windows.yml) runs on pushes to `hardening/local-first` and `release/**` with read-only repository access. It verifies the downloaded [whisper.cpp](https://github.com/ggml-org/whisper.cpp/releases/tag/b5907) archive, [tiny.en model](https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-tiny.en.bin) and public speech sample before use. It tests local dictation through the microphone button, cancellation, the keyboard helper startup, Windows encryption and the extracted application. It uses a simulated microphone and dummy cloud credentials. Release branches also build an installer with Inno Setup 6.7.4, verify install, launch, reinstall and uninstall on a disposable GitHub-hosted Windows runner, then upload the setup program as a build artifact. The Beta 2 installer check upgrades the verified Beta 1 release in place and checks that a sample note survives. The workflow does not publish a release, sign code or contact Groq. See build/installer.ps1 for the packaging step and the bundled third-party notices in resources/Whisper.

Before releasing, check a physical microphone and the talk key on a Windows desktop. In a scratch document, verify opt-in paste, then change focus while processing and confirm the other window receives no text. Check both approval and cancellation for any selected text with a dedicated test account and non-sensitive input.

## Data and consent

- Audio travels in memory through standard input to whisper.cpp, or over HTTPS to Groq when enabled. Voxa creates no recording or prompt files. Trust the CLI you select, since it runs independently.
- **Optional cloud transcription** requires a key and confirmation. Audio-only mode sends audio and the language setting. Text processing is a separate checkbox. It can send transcripts, expanded snippets, dictionary terms and style instructions for cleanup. Review [Groq's data controls](https://console.groq.com/docs/your-data) before enabling.
- Command Mode requires Groq text processing. With the talk key, say “Hey Voxa” and an instruction. Voxa uses the clipboard to copy selected text before asking for permission to send it. Cancel to keep the selection out of the request. The clipboard can change even if you cancel. Windows clipboard history or sync can retain copied text.
- Return to local mode or quit from the tray to forget the Groq key. Closing the window only hides it. The key listener stays active while configured. Clean and Raw work locally. Advanced styles require Groq text processing.
- History is held in memory unless you opt into encrypted history. Preferences, dictionary, snippets, recent usage times and any enabled history are encrypted using Electron safeStorage under the current Windows account. This does not protect against other programs running as you. Disable history persistence or clear history to replace the saved history on the next successful save.
- The original app's `%USERPROFILE%\.voxa` folder is never imported or erased. If you used that app, review its old recordings and credentials separately and rotate any previously stored Groq key.
