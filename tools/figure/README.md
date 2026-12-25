# The training figure

Builds the two bodies the app animates: `assets/www/js/data/body-male.js` and `body-female.js`.

They start from the MakeHuman base mesh, targets and default rig, which MakeHuman releases under CC0 (free for any use, no credit needed). The scripts pose, smooth and reshape that body into a faceless mannequin, add the shorts, top and shoes, paint muscle regions and pack everything for the phone.

1. Get the MakeHuman source and point `MAKEHUMAN_DATA` at its `makehuman/data/` folder (keep the trailing slash).
2. `pip install bpy numpy scipy pillow`
3. Run `base.py`, `sub.py`, `sculpt.py`, `export.py`, then `pack.py ../../assets/www/js/data`.

No MakeHuman program code is included in the app.
