# Three.js r180 glTF modules

Added only GLTFLoader.js and GLTFExporter.js from official Three.js r180.
Existing Three.js core remains revision 180. No npm install or version upgrade.

Upstream: https://github.com/mrdoob/three.js
Tag: r180
Resolved commit: 9e8635e2031c25859dc47ba07e72230dccb2682a
License: MIT, existing vendor/three/LICENSE.

Files and SHA256:

- examples/jsm/exporters/GLTFExporter.js — E7C29444454EB321B39E4C8B3062944F4FD5299A0E7483E9CB8C0594CDEC829F
- examples/jsm/loaders/GLTFLoader.js — 67AC5551FDAFA6E349BD80C8F8E5E39C136D6B2FB1AD647DB9ABB21DC86F9E4A

Official source URLs:

- https://raw.githubusercontent.com/mrdoob/three.js/r180/examples/jsm/exporters/GLTFExporter.js
- https://raw.githubusercontent.com/mrdoob/three.js/r180/examples/jsm/loaders/GLTFLoader.js

Imports reviewed: exporter uses three; loader uses three plus the existing BufferGeometryUtils.js. These files are browser modules, not installation scripts. No new npm lifecycle scripts were executed.
