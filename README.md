<!-- webwriter:metadata:start -->
# Hash (`@webwriter/hash@2.1.2`)
[License: MIT](LICENSE) · Version 2.1.2 · `npm install @webwriter/hash`

Visually create hashing workflows with keys, salts, and hash functions.
<!-- webwriter:metadata:end -->

<!-- webwriter:manual:start -->
### Activities

- **What a hash is:** one Key → SHA-256 → Hash Value row with an empty key. Learners type and see that the same input gives the same hash and one changed letter a completely different one.
- **Comparing algorithms:** one Key → Hash Function → Hash Value row per algorithm. A hash function node has one algorithm; its channels hash several inputs with it.
- **Salting:** a salted and an unsalted copy of one password through the same SHA-256 node, as below. State what salting does accurately: the same password gives different hashes only under different salts, which defeats precomputed hash tables and spotting users who share a password; it does not stop guessing common passwords, because the salt is stored next to the hash.
- **Guessing a password:** give the hash to crack in the text, with the same algorithm, in lowercase hex and computed exactly, for example by typing the password into a key node in the editor and copying the result. A made-up digest never matches. The widget checks nothing; pair it with a quiz task for the answer.

```html
<webwriter-hash><script type="application/json" slot="data">{"editorState":{"nodes":[
{"id":"k1","label":"Key","customTitle":"Password","x":0,"y":0,"value":"sunflower"},
{"id":"s1","label":"Salt","x":260,"y":0,"saltValue":"x7Qp2"},
{"id":"k2","label":"Key","customTitle":"Same password","x":260,"y":350,"value":"sunflower"},
{"id":"h1","label":"HashFunction","x":520,"y":0,"selectedFunction":"sha256","inputsCount":2},
{"id":"v1","label":"HashValue","customTitle":"Salted","x":780,"y":0},
{"id":"v2","label":"HashValue","customTitle":"Unsalted","x":780,"y":350}],
"connections":[
{"source":"k1","sourceOutput":"key-output","target":"s1","targetInput":"salt-input"},
{"source":"s1","sourceOutput":"salt-output","target":"h1","targetInput":"in-0"},
{"source":"h1","sourceOutput":"out-0","target":"v1","targetInput":"hash-value-input"},
{"source":"k2","sourceOutput":"key-output","target":"h1","targetInput":"in-1"},
{"source":"h1","sourceOutput":"out-1","target":"v2","targetInput":"hash-value-input"}]}}</script></webwriter-hash>
```

### Limitations

- Nothing is hidden or locked, so never put the answer to a guessing task in a key node. A new salt changes the hash. Only authors rename nodes.
- Key nodes are not linked: when several keys hold the same text for a comparison, a learner who tries another text must change each of them. Say so in the text.
- Older documents may keep the graph in an `editorstate` attribute; it is moved into the data block on load. Write the block instead.

### Use

- Keyboard: nodes and sockets are tab stops. Enter on an output socket starts a wire and Enter on an input socket ends it; arrow keys move the selected nodes and Delete removes the selection. In edit mode, Enter or F2 renames a node.
- Pointer and touch: drag to move, drag from a socket to wire, or tap a socket and then another.
- Layout: a block from 300 px to 2100 px wide and 600 px high (520 px below 480 px wide, 700 px from 1400 px). On load the view zooms out until all nodes fit, beside the node menu when it is open, so text shrinks as the graph grows: in an 840 px block, two rows of four columns show at about 70 % and four rows of three at about 50 % with the spacing in the schema. Keep to four rows or fewer. Readers zoom with the wheel, a pinch or the + and − keys, and pan by dragging the background. Below 480 px the node menu narrows and the title pill hides.
- Print: the graph and its hash values as drawn, without tools.
<!-- webwriter:manual:end -->

<!-- webwriter:reference:start -->
## Usage
Each widget is a custom element with a script and a stylesheet. From a CDN:

```html
<link href="https://cdn.jsdelivr.net/npm/@webwriter/hash/dist/widgets/webwriter-hash.css" rel="stylesheet">
<script type="module" src="https://cdn.jsdelivr.net/npm/@webwriter/hash/dist/widgets/webwriter-hash.js"></script>
<webwriter-hash></webwriter-hash>
```

With a bundler, run `npm install @webwriter/hash` and import `@webwriter/hash/widgets/webwriter-hash.js`.

## `WebwriterHash` (`<webwriter-hash>`)

Hashing lab: learners type text into key nodes and see its hex digest live in hash value nodes, optionally salted, with a chosen algorithm.
Use it to introduce hashing, compare algorithms, show what a salt changes, and for password-guessing activities.
The graph of nodes and wires is in the data block, `<script type="application/json" slot="data">`; without nodes the widget shows Key → Salt → SHA-256 → Hash Value.
Readers can always type keys, pick hash functions, draw new salts, move nodes and rewire, and none of this can be turned off; `allowadding` and `allowdeleting` also let them add and remove nodes.
Nothing is scored: a hash value node shows the digest of its input and cannot hold a target hash.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `allowadding` | `boolean` | Readers may add nodes from the node menu, which is then shown, open at the start. Added nodes start unwired, with an empty key, SHA-256 or a random salt. A boolean attribute: present with any value, even "false", it allows adding; leave it out to forbid it. Authors always may; edit mode sets it on a widget without nodes, and markup with nodes keeps what it has. | `false` |
| `allowdeleting` | `boolean` | Readers may delete nodes (trash button) and the selection (Delete key); without it they can still drag wire ends off. A boolean attribute: present with any value, even "false", it allows deleting; leave it out to forbid it. Authors always may; edit mode sets it on a widget without nodes. | `false` |

**Data block:** The nodes with their kind, position and settings, and the wires between their sockets.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/hash@2/schemas/graph.schema.json",
  "title": "Hash graph",
  "description": "The data block of <webwriter-hash>: the node graph under `editorState`. Data flows Key → (Salt) → HashFunction → HashValue. Without nodes, the widget shows Key → Salt → SHA-256 → Hash Value and writes that graph into the block. Other top-level keys are kept.",
  "type": "object",
  "properties": {
    "editorState": {
      "description": "The graph. When the widget writes it, it keeps only `nodes` and `connections`, and only the fields of each node's kind.",
      "type": "object",
      "properties": {
        "nodes": {
          "description": "The nodes, any number of each kind. A node without a string `id` or a known `label` is dropped.",
          "type": "array",
          "items": {
            "$ref": "#/$defs/node"
          },
          "default": []
        },
        "connections": {
          "description": "Wires from an output socket to an input socket. Allowed: Key → Salt or HashFunction, Salt → HashFunction, HashFunction → HashValue. Each socket holds one wire, so a key feeds one node: to show one password with and without salt, use two key nodes. A wire that breaks these rules, names a missing node or socket, or reuses a socket is dropped on load.",
          "type": "array",
          "items": {
            "$ref": "#/$defs/connection"
          },
          "default": []
        }
      }
    }
  },
  "$defs": {
    "node": {
      "description": "A node. Only the fields of its kind are read: `value` for Key, `saltValue` for Salt, `selectedFunction` and `inputsCount` for HashFunction. A HashValue node shows the lowercase hex digest of what reaches it, nothing for an empty input; it cannot hold a fixed or target hash.",
      "type": "object",
      "required": [
        "id",
        "label"
      ],
      "properties": {
        "id": {
          "description": "Unique within the graph; connections refer to it.",
          "type": "string",
          "examples": [
            "k1"
          ]
        },
        "label": {
          "description": "The kind of node: Key (text to hash, output `key-output`), Salt (appends a salt, input `salt-input`, output `salt-output`), HashFunction (inputs `in-0` … `in-3`, outputs `out-0` … `out-3`), HashValue (input `hash-value-input`).",
          "enum": [
            "Key",
            "Salt",
            "HashFunction",
            "HashValue"
          ]
        },
        "customTitle": {
          "description": "Heading shown on the node, such as \"Password\". Missing, empty or equal to `label`: the translated name of the kind, in English Key, Salt, Hash Function or Hash Value.",
          "type": "string"
        },
        "x": {
          "description": "Left edge on the canvas, in pixels. Nodes are 200 px wide (HashValue 220 px). Put one pipeline per row, columns 260 px apart: Key 0, Salt 260, HashFunction 520, HashValue 780; without any salt node, Key 0, HashFunction 260, HashValue 520.",
          "type": "number",
          "default": 0
        },
        "y": {
          "description": "Top edge on the canvas, in pixels. Nodes are up to about 220 px high, a Salt node 300 px: keep rows 250 px apart, 350 px below a row with a salt. The view zooms out until all nodes fit, so every extra row makes all text smaller.",
          "type": "number",
          "default": 0
        },
        "value": {
          "description": "Key: the text to hash. An empty string leaves it for learners to type.",
          "type": "string",
          "default": ""
        },
        "saltValue": {
          "description": "Salt: text appended to the incoming key with no separator before hashing (key `abc`, salt `xy`: `abcxy` is hashed). Missing: a random 5-character salt is drawn on load; give one for a reproducible hash. Readers can draw a new random salt.",
          "type": "string",
          "examples": [
            "x7Qp2"
          ]
        },
        "selectedFunction": {
          "description": "HashFunction: the algorithm. Digests are 40 hex characters for sha1; 64 for sha256, sha3_256, keccak_256 and blake3; 96 for sha384; 128 for sha512. Readers can change it.",
          "enum": [
            "sha1",
            "sha256",
            "sha384",
            "sha512",
            "sha3_256",
            "keccak_256",
            "blake3"
          ],
          "default": "sha256"
        },
        "inputsCount": {
          "description": "HashFunction: the number of channels. Channel N hashes what reaches `in-N` and sends it out of `out-N`, so one node hashes up to four inputs side by side with its one algorithm. It must exceed the highest channel you wire: 1 (or omitted) when only `in-0` is wired, 2 for `in-1`. The widget then adds one free channel, up to 4, so saved graphs show one more.",
          "type": "integer",
          "minimum": 1,
          "maximum": 4,
          "default": 1
        }
      }
    },
    "connection": {
      "description": "A wire. Socket names are listed under the node `label`.",
      "type": "object",
      "required": [
        "source",
        "sourceOutput",
        "target",
        "targetInput"
      ],
      "properties": {
        "source": {
          "description": "The `id` of the node the wire leaves.",
          "type": "string"
        },
        "sourceOutput": {
          "description": "The output socket of the source node.",
          "enum": [
            "key-output",
            "salt-output",
            "out-0",
            "out-1",
            "out-2",
            "out-3"
          ]
        },
        "target": {
          "description": "The `id` of the node the wire enters.",
          "type": "string"
        },
        "targetInput": {
          "description": "The input socket of the target node; a hash function's `out-N` carries the hash of its `in-N`.",
          "enum": [
            "salt-input",
            "hash-value-input",
            "in-0",
            "in-1",
            "in-2",
            "in-3"
          ]
        }
      },
      "examples": [
        {
          "source": "k1",
          "sourceOutput": "key-output",
          "target": "h1",
          "targetInput": "in-0"
        }
      ]
    }
  }
}
```

</details>

**Signals:**
- `hash` (string): The hex digest shown by the first hash value node in `nodes`, or an empty string while it shows nothing.

**Properties:**
- `graph`: The graph from the data block, in the shape the editor works with: unknown nodes and connections that break the wiring rules are dropped, missing fields get their defaults and the channels of the hash functions follow their connections. Without nodes the default pipeline shows.

**CSS parts:**
- `canvas`: The area that holds the graph.
- `node`: A node.
- `title`: The title of a node.

**CSS properties:**
- `--ww-text-color`: Text color of titles and labels.
- `--ww-font-family`: Font family.
- `--ww-theme-accent-1`: Selection and focus.
- `--ww-theme-accent-2`: Border of key nodes.
- `--ww-theme-accent-3`: Border of hash function nodes.
- `--ww-theme-accent-4`: Border of hash value nodes.
- `--ww-theme-accent-5`: Border of salt nodes.

**Methods:**
- `importJson(file)`: Import handler for `.json`: a file shaped like `editorState` in the data block, `{"nodes":[…],"connections":[…]}`. The whole file is checked first: it needs a node, and every node a unique id and a known kind. The returned function replaces the graph; wires that break the rules are dropped.
- `exportJson()`: Export handler for `application/json`: `hash-flow.json` with the current graph, shaped like `editorState`, including the default pipeline of an untouched widget.
- `zoomToNodes()`: Fits the view to the nodes, beside the drawer if it is open.
- `deleteSelection()`: Widget action: removes the selected nodes with their connections, and the selected connections.

**Editing config:** `label: Hash` · `importFormats: .json` · `exportFormats: application/json`

## Examples
Markup from the package's snippets: the most complete example of each widget variant, and one from each snippet. `…` marks a data URL shortened to its media type. Copy the structure and attribute encoding, then replace the content.

<details>
<summary>Password Pioneers Station-1: <code>&lt;webwriter-hash&gt;</code></summary>

```html
<webwriter-hash id="ww-3d7a66f8-8323-4543-b6fe-5a0a0471c33d" allowadding="" allowdeleting=""><script type="application/json" slot="data">{"editorState":{"nodes":[{"id":"f31b52c3ba1a53d1","label":"Key","customTitle":"Key","x":226.65656525242417,"y":-4.611436303780264,"value":""},{"id":"afd6876977d65732","label":"HashFunction","customTitle":"HashFunction","x":520,"y":0,"selectedFunction":"sha256","inputsCount":2},{"id":"4f2d9ba0f9bece73","label":"HashValue","customTitle":"HashValue","x":780,"y":0}],"connections":[{"source":"afd6876977d65732","sourceOutput":"out-0","target":"4f2d9ba0f9bece73","targetInput":"hash-value-input"},{"source":"f31b52c3ba1a53d1","sourceOutput":"key-output","target":"afd6876977d65732","targetInput":"in-0"}]}}</script></webwriter-hash>
```

</details>

<details>
<summary>Password Pioneers Station-2: <code>&lt;webwriter-hash&gt;</code></summary>

```html
<webwriter-hash id="ww-cad33818-1270-44af-9ed9-924d378b2fa4" allowadding="" allowdeleting=""><script type="application/json" slot="data">{"editorState":{"nodes":[{"id":"1e2ba110b73758a2","label":"Key","customTitle":"Key","x":238.70183041221216,"y":0.22261770148026316,"value":""},{"id":"35e7268f6a2370e9","label":"HashFunction","customTitle":"HashFunction","x":520,"y":0,"selectedFunction":"sha256","inputsCount":2},{"id":"9456e4a17dfcedc4","label":"HashValue","customTitle":"HashValue","x":780,"y":0}],"connections":[{"source":"35e7268f6a2370e9","sourceOutput":"out-0","target":"9456e4a17dfcedc4","targetInput":"hash-value-input"},{"source":"1e2ba110b73758a2","sourceOutput":"key-output","target":"35e7268f6a2370e9","targetInput":"in-0"}]}}</script></webwriter-hash>
```

</details>

<details>
<summary>Password Pioneers Station-3: <code>&lt;webwriter-hash&gt;</code></summary>

```html
<webwriter-hash id="ww-343f5b43-b362-4a69-a386-b694d9e7b28d" allowadding="" allowdeleting=""><script type="application/json" slot="data">{"editorState":{"nodes":[{"id":"50d6b785536a2ce9","label":"Key","customTitle":"Key","x":0,"y":0,"value":""},{"id":"8c1c4c7012fda243","label":"Salt","customTitle":"Salt","x":260,"y":0,"saltValue":"w2gss"},{"id":"9ca617355067b20c","label":"HashFunction","customTitle":"HashFunction","x":520,"y":0,"selectedFunction":"sha256","inputsCount":2},{"id":"73bec2e04f832157","label":"HashValue","customTitle":"HashValue","x":780,"y":0}],"connections":[{"source":"50d6b785536a2ce9","sourceOutput":"key-output","target":"8c1c4c7012fda243","targetInput":"salt-input"},{"source":"8c1c4c7012fda243","sourceOutput":"salt-output","target":"9ca617355067b20c","targetInput":"in-0"},{"source":"9ca617355067b20c","sourceOutput":"out-0","target":"73bec2e04f832157","targetInput":"hash-value-input"}]}}</script></webwriter-hash>
```

</details>

## Snippets
Examples and templates that WebWriter inserts as they are: Password Pioneers Station-1 (`@webwriter/hash/snippets/password-pioneers-station-1.html`), Password Pioneers Station-2 (`@webwriter/hash/snippets/password-pioneers-station-2.html`), Password Pioneers Station-3 (`@webwriter/hash/snippets/password-pioneers-station-3.html`).

*Attributes configure a widget in HTML; properties, methods and events are its JavaScript API. Signals are values a widget publishes; a widget with an id publishes them as `#id[signal]`, which another widget's effect attribute reads. Editing config describes how [WebWriter](https://webwriter.app) treats the widget.*
<!-- webwriter:reference:end -->

---
*Generated with @webwriter/build@1.16.0*
