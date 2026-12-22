# bmwApps

Apps for BMW iDrive 7 (MGU) cars, installed through the community MGU Store. Each folder in `apps/` is one app; the
Store lists them all from this one source.

| App | What it is |
| --- | --- |
| **BMW Cluster** (`apps/bmw_cluster`) | A digital instrument cluster: the McLaren Artura style looks of supercrossed's [Artura Cluster](https://github.com/supercrossed/artura-cluster) (7 looks, 46 gauges, one-tap setups) plus the **M8** and **R8** looks from M8 Cluster, with now playing and the Waze map. Pick a look for each drive mode under **Drive modes**; the M8 and R8 settings are on the **M8 & R8** tab. |

## Install

Store source to add:

```
AnamRaz/bmwApps
```

Parked, ignition on:

1. In the Store, install or update **Cluster Render** (source `robertnisipeanu/idrive-apps`).
2. Uninstall any other app that draws on the cluster, such as **M8 Cluster** or Cluster Themes. Two cluster apps draw over each other.
3. In the Store: **Settings, Add source**, enter **`AnamRaz/bmwApps`**.
4. Install **BMW Cluster**. The Store builds it on the car from this repository.
5. Open it once from the apps menu. From then on it starts with the car.

To go back: uninstall BMW Cluster; BMW's own cluster comes back at the next start.

## Adding an app

Make a folder `apps/<id>` with an `app.json` (id, title, version, screens, settings) and a `main.js`, as the kit
(`kit/`, cauliflowermossgrape's MGU App Kit) expects; `python3 kit/tools/build.py <id>` builds it as the Store will.
Code more than one app uses can go in `shared/` and be listed in an app's `app.json` "shared".

## On a PC

- `node bench/server.js`: the Artura looks and the settings page, at http://localhost:8090.
- `node bench/m8r8/server.js bmw_cluster`: the M8 and R8 looks (that bench draws picture layers too).
- `node test/run.js`: the checks (needs `dist/bmw_cluster`, made by either bench or the build). Node 8.16.2 is the car's.

## Credits and licences

MIT (LICENSE). The Artura looks, the page, the bench and the tests are supercrossed's Artura Cluster
([docs/artura.md](docs/artura.md), [guide](docs/guide.md)); the M8 and R8 looks' engine (`shared/`) is bimmer-lab's
Cluster Themes as changed for M8 Cluster; `kit/` is cauliflowermossgrape's MGU App Kit. Third-party notices, fonts
included: `apps/bmw_cluster/NOTICE`. A hobby project, not made or approved by BMW or McLaren.
