# vMix shortcut scripts — Kabaddi scoreboard and raid effects

Run vMix and Kabaddi Scoreboard Overlay on the same Windows PC. Start **Overlay Service** and keep the app running in the system tray before using the shortcuts.

## Raid-effect triggers (8 scripts)

These scripts fire the transparent Raid Effects Browser Source through the local HTTP API. They do not need an OBS or vMix WebSocket connection.

| Script file | Trigger |
|---|---|
| `Raid_Do_Or_Die.vb` | Do or Die |
| `Raid_Super_Tackle.vb` | Super Tackle |
| `Raid_Time_Out.vb` | Time Out |
| `Raid_Last_5_Min.vb` | Last 5 Minutes |
| `Raid_Last_4_Min.vb` | Last 4 Minutes |
| `Raid_Last_3_Min.vb` | Last 3 Minutes |
| `Raid_Last_2_Min.vb` | Last 2 Minutes |
| `Raid_Last_1_Min.vb` | Last 1 Minute |

Each raid script sends one POST request to `http://127.0.0.1:3210/api/raid/trigger`. The active duration is read from the Raid Effects Console settings. Setting an effect to **Hold** keeps it visible until it is cleared from the console.

### Import the raid scripts into vMix

For each downloaded raid-effect `.vb` file:

1. Open **vMix Settings → Scripting**.
2. Add a script and give it the corresponding file name (or another name you prefer).
3. Paste the contents of the downloaded VB.NET file into the script editor and save.
4. Open **Settings → Shortcuts → Add**.
5. Choose function **ScriptStart**, select the script, and assign a keyboard key or controller button.
6. Repeat for all eight raid triggers.

## Existing layout and player scripts

For the vMix-control-ready layouts (Velocity v16, Turbo V3, Velocity v15 and classic Turbo), the original six layout/player scripts remain available:

| Script file | Action |
|---|---|
| `Turbo_Overlay_IN.vb` | Play the original overlay IN animation |
| `Turbo_Overlay_OUT.vb` | Play the overlay OUT animation |
| `Team_A_Player_Minus.vb` | Reduce Team A on-court players by one |
| `Team_A_Player_Plus.vb` | Add one Team A on-court player |
| `Team_B_Player_Minus.vb` | Reduce Team B on-court players by one |
| `Team_B_Player_Plus.vb` | Add one Team B on-court player |

Those six layout/player scripts use the existing vMix command endpoint: `http://127.0.0.1:3210/vmix?cmd=COMMAND`.

## Notes

- Raid scripts trigger the app's local raid HTTP API; no WebSocket connection or password is required.
- Layout/player scripts use the separate vMix command endpoint and only apply to the listed vMix-control-ready layouts.
- Start Overlay Service before using any script. If the app or local service is stopped, vMix will report a connection error in its Script console.
- The raid effects are displayed in the transparent Browser Source URL: `http://127.0.0.1:3210/raid?mode=overlay`.
