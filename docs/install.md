# Installing Artura Cluster

> In bmwApps this app is **BMW Cluster**, from the Store source **`AnamRaz/bmwApps`**, with the M8 and R8 looks added (see the [README](../README.md)). What follows is Artura Cluster's own documentation.

## Before you start

- A BMW with **iDrive 7** and the fully digital cluster, with the community **mgu Store** already on the head unit.
- **Cluster Render**, from the Store source `robertnisipeanu/idrive-apps`. Use the newest version; this app was written against
  0.9.7.
- The car **parked**, with the ignition on.

> Apps that don't come from BMW are installed at your own risk and may affect your warranty. This one has **not been tested in a
> car yet**. It only reads from the car and never writes to a control unit, but it covers BMW's own display. Keep to BMW's
> warnings, and don't change settings while driving.

## Install

1. In the Store, install **Cluster Render**.
2. Turn off any other app that draws on the cluster, such as Cluster Themes: set its theme to Off, or switch off its "Start with
   the car". Two cluster apps draw over each other.
3. In the Store: **Settings, Add source**, enter **`supercrossed/artura-cluster`**.
4. Install **Artura Cluster**. The Store builds it on the car from this repository.
5. Open it once from the apps menu. From then on it starts with the car.

## Set it up for your car

Do this once, parked.

1. **Settings, Time zone.** The car's clock runs on UTC, so the time is wrong until you pick your zone. Named zones handle
   daylight saving themselves.
2. **Settings, Units**, plus Pressures and Power.
3. **Engine:** Redline, Fuel cutoff, Most power, Most torque and Fuel tank. The scales, the shift lights, the power bar and the
   fuel percentage depend on them. The defaults are 7000 and 7200 rpm, 280 kW (375 hp), 500 Nm (369 lb-ft) and 59 L.
   Boost needs nothing: its scale learns your engine.
4. **Gauges:** go through the values and see which ones your car provides. "no data from the car" means it doesn't answer that
   one; pick something else for that place.
5. **Warnings:** check the temperature limits against your engine. Tyres follow the pressures the car asks for; pick your own if you
   run others.
6. **Settings, 48 V battery:** turn it on if you have a mild hybrid.
7. **Settings, Leave room for the driver camera:** turn it on if your cluster has the camera in the top middle.

![The Engine page](images/page-engine.png)

## Check it

- **Settings, Demo data, On** plays a made-up drive, so you can see everything move while parked. It stops for good as soon as the
  car itself drives.
- **Drive modes:** tap a dial to see that look on the cluster for 15 seconds.
- The line at the bottom of every settings page says what the cluster shows, for example "Sport · Sport · 10 of 10 layers". While the revs
  move it also says how often the car sends them.

## If something is off

| What you see | What to do |
| --- | --- |
| "Waiting for Cluster Render" | Install it or update it, then restart the head unit. |
| "Waiting for the drive mode" | Switch the drive mode once. After a few seconds Comfort shows anyway. |
| Fewer layers than expected, "5 of 10 layers" | Another app is using the cluster. Turn it off. |
| Two dashboards on top of each other | The same: another cluster app is still on. |
| The clock is hours off | Set the time zone. |
| Shift lights come too early or late | Set Redline and Shift point. Below 77 °C (171 °F) of oil the redline is lower on purpose; "Lower redline while the oil is cold" turns that off. |
| Fuel percentage is wrong | Set Fuel tank to your tank's size. |
| The boost bar never fills, or is always full | Set Most power to your engine's, then do one full-throttle run; or pick a number under Engine, Full boost. |
| A temperature turns yellow in normal driving | Raise its limit on the Warnings page. |
| The wrong letter next to the gear | It is what the car reports. If yours reports nothing, it stays on D. |
| A gauge shows "--" | The car doesn't provide that value, or hasn't yet. Control units that don't answer are asked again after a minute, the 48 V battery after five. |
| The G-force dot goes the wrong way | Settings, "Swap left and right in G-force". |
| The dash is too dark at night | Colours, "Brightness in the dark": 100 % leaves the dimming to the car. |
| Two turn signals on each side | One is BMW's, which no app can move. Settings, "Turn signals next to the rev counter" turns ours off. |
| The rev needle twitches, or feels late | Settings, "Rev needle": Smooth against twitching, Quick against the delay. |
| The rev counter stutters | Look at it with the settings page closed. Still so: the line "revs:" in the app's log says how often the car sends the revs and how long the app ever paused. Please put it in an issue. |
| The status line says "calm" | Cluster Render dropped out twice within a minute, so the app slowed down until the next start. |
| BMW's own messages are covered | Settings, "Leave BMW's bottom strip clear". |

## Going back to BMW's cluster

- **For one drive mode:** Drive modes, Look, **BMW's own**.
- **Until you open it again:** Settings, **Start with the car** off, then restart the head unit.
- **For good:** uninstall Artura Cluster in the Store.
