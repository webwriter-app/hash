import { checkFileSize } from "@webwriter/widget/messages/shared";
import { html, nothing, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { LitElementWw, computed, signal } from "@webwriter/lit";
import { Permissions } from "@webwriter/lit/permissions";
import { jsonData } from "@webwriter/lit/data";
import { Drag, type DragCommitDetail } from "@webwriter/lit/drag";
import { SceneController } from "@webwriter/lit/scene";
import { Shortcuts } from "@webwriter/lit/shortcuts";
import { Viewport, type ViewportFitDetail } from "@webwriter/lit/viewport";
import { localizer } from "@webwriter/lit/localize";
import { sceneElements, webglAvailable, type ConnectDetail, type DisconnectDetail, type MoveDetail, type ReconnectDetail, type SelectDetail } from "@webwriter/widget/scene";
import { PixiScene } from "@webwriter/widget/scene/pixi";
import { transaction } from "@webwriter/widget/transaction";
import "@webwriter/lit/shoelace.css";

import SlIcon from "@shoelace-style/shoelace/dist/components/icon/icon.component.js";
import SlDrawer from "@shoelace-style/shoelace/dist/components/drawer/drawer.component.js";
import SlTooltip from "@shoelace-style/shoelace/dist/components/tooltip/tooltip.component.js";
import SlSelect from "@shoelace-style/shoelace/dist/components/select/select.component.js";
import SlOption from "@shoelace-style/shoelace/dist/components/option/option.component.js";
import SlTextarea from "@shoelace-style/shoelace/dist/components/textarea/textarea.component.js";
import SlInput from "@shoelace-style/shoelace/dist/components/input/input.component.js";
import IconFocus2 from "@tabler/icons/outline/focus-2.svg";
import IconLayoutSidebar from "@tabler/icons/outline/layout-sidebar.svg";
import IconTrash from "@tabler/icons/outline/trash.svg";

import { EditorDock } from "../components/editor/editor-dock";
import { KeyNodeUI } from "../components/nodes/key-node";
import { SaltNodeUI } from "../components/nodes/salt-node";
import { HashFunctionNodeUI } from "../components/nodes/hash-function-node";
import { HashValueNodeUI } from "../components/nodes/hash-value-node";
import { displayNodeTitle, nodeTitle } from "../components/nodes/node-titles";
import { renderPrintPicture, type PrintNode, type PrintWire } from "../components/editor/print-picture";
import { styles } from "../components/webwriter-hash.styles";
import { acceptedKinds, connect, connectionKey, createNode, defaultGraph, disconnect, evaluate, flowSignature, linkKind, normalize, NODE_LABELS, ports, reconnect, removeNodes, updateNode, type Flow, type Graph, type GraphNode, type NodeLabel } from "../model/hashing/graph";
import { hash_algorithm_labels } from "../model/hashing/algorithms";
import { readFlow, writeFlow } from "../model/hashing/exchange";
import { sourceLocale, targetLocales } from "../../localization/generated/locale-codes.js";

/** The room kept free around the nodes when the view is fitted. */
const FIT_PADDING = 60;
/** The width of the open drawer, which covers the left of the window, when its size is not set by the styles. */
const DRAWER_WIDTH = 170;
/** Where a dropped node is placed before its size is known: the widths of the node kinds. */
const NODE_WIDTH: Record<NodeLabel, number> = { Key: 200, Salt: 200, HashFunction: 200, HashValue: 220 };
const NODE_CLASS: Record<NodeLabel, string> = { Key: "key", Salt: "salt", HashFunction: "hash-function", HashValue: "hash-value" };

/** The connection that a wire between two ports stands for. */
const wireOf = (from: string, to: string) => {
    const [source, sourceOutput] = from.split(":");
    const [target, targetInput] = to.split(":");
    return { source, sourceOutput, target, targetInput };
};

/**
 * Hashing lab: learners type text into key nodes and see its hex digest live in hash value nodes, optionally salted, with a chosen algorithm.
 * Use it to introduce hashing, compare algorithms, show what a salt changes, and for password-guessing activities.
 * The graph of nodes and wires is in the data block, `<script type="application/json" slot="data">`; without nodes the widget shows Key → Salt → SHA-256 → Hash Value.
 * Readers can always type keys, pick hash functions, draw new salts, move nodes and rewire, and none of this can be turned off; `allowadding` and `allowdeleting` also let them add and remove nodes.
 * Nothing is scored: a hash value node shows the digest of its input and cannot hold a target hash.
 *
 * @data {schemas/graph.schema.json} - The nodes with their kind, position and settings, and the wires between their sockets.
 * @cssprop --ww-text-color - Text color of titles and labels.
 * @cssprop --ww-font-family - Font family.
 * @cssprop --ww-theme-accent-1 - Selection and focus.
 * @cssprop --ww-theme-accent-2 - Border of key nodes.
 * @cssprop --ww-theme-accent-3 - Border of hash function nodes.
 * @cssprop --ww-theme-accent-4 - Border of hash value nodes.
 * @cssprop --ww-theme-accent-5 - Border of salt nodes.
 * @part canvas - The area that holds the graph.
 * @part node - A node.
 * @part title - The title of a node.
 */
@customElement("webwriter-hash")
export class WebwriterHash extends LitElementWw {
    static styles = [styles];

    static scopedElements = {
        ...sceneElements,
        "ww-scene": webglAvailable() ? PixiScene : sceneElements["ww-scene"],
        "sl-icon": SlIcon,
        "sl-drawer": SlDrawer,
        "sl-tooltip": SlTooltip,
        "sl-select": SlSelect,
        "sl-option": SlOption,
        "sl-textarea": SlTextarea,
        "sl-input": SlInput,
        "editor-dock": EditorDock,
        "key-node": KeyNodeUI,
        "salt-node": SaltNodeUI,
        "hash-function-node": HashFunctionNodeUI,
        "hash-value-node": HashValueNodeUI,
    };

    // No effects: the keys are typed in the nodes, and with several key nodes it would be unclear which one a source feeds.

    get options() {
        return {
            allowAdding: { type: "checkbox" as const, permission: true, label: this.msg("Adding Nodes") },
            allowDeleting: { type: "checkbox" as const, permission: true, label: this.msg("Deleting Nodes") },
            importJson: { type: "file" as const, accept: ".json", label: { _: "Import JSON", de: "JSON importieren" } },
            exportJson: { type: "button" as const, label: { _: "Export JSON", de: "JSON exportieren" } },
            deleteSelection: {
                type: "button" as const,
                label: this.msg("Delete selection", { desc: "Action that removes the selected nodes and connections" }),
                shortcut: "Delete",
                can: "allowDeleting",
            },
        };
    }

    // The signal instances stay the same for the life of the widget.
    #hash = signal("");
    readonly signals = {
        /** The hex digest shown by the first hash value node in `nodes`, or an empty string while it shows nothing. */
        hash: { signal: computed(() => this.#hash.get()), shape: "string", label: "Hash value" },
    };

    #permissions = new Permissions(this);
    // Fit beside the drawer on resize, without moving the view when a node is added.
    #viewport = new Viewport(this, {
        bounds: () => this.#scene.extent(),
        margin: 3000,
        wheel: "zoom",
        fit: () => ({
            padding: this.clientWidth < 480 ? 8 : FIT_PADDING,
            maxScale: 1,
            inset: { left: this.#drawer?.open ? this.#drawerWidth : 0 },
            follow: "window",
        }),
    });
    // Dock entries are dragged onto the canvas; the commit creates the node.
    #drag = new Drag(this, {
        viewport: this.#viewport.core,
        can: () => this.#permissions.can("allowAdding"),
        lift: { opacity: 0.9, boxShadow: "0 4px 10px rgba(0, 0, 0, 0.2)" },
    });
    #scene: SceneController = new SceneController(this, { viewport: this.#viewport.core });
    #shortcuts = new Shortcuts(this);
    #data = jsonData<{ editorState?: Partial<Graph> }>(this, {
        defaults: {},
        validate: ({ editorState }) => editorState === undefined || (typeof editorState === "object" && editorState !== null),
    });

    protected localize = localizer(this, {
        sourceLocale,
        targetLocales,
        load: (locale) => import(`../../localization/generated/${locale}.ts`),
        drawer: true,
    });
    readonly msg = this.localize.msg;

    /**
     * Readers may add nodes from the node menu, which is then shown, open at the start. Added nodes start unwired, with an empty key, SHA-256 or a random salt.
     * A boolean attribute: present with any value, even "false", it allows adding; leave it out to forbid it.
     * Authors always may; edit mode sets it on a widget without nodes, and markup with nodes keeps what it has.
     */
    @property({ type: Boolean, attribute: true, reflect: true }) accessor allowAdding = false;
    /**
     * Readers may delete nodes (trash button) and the selection (Delete key); without it they can still drag wire ends off.
     * A boolean attribute: present with any value, even "false", it allows deleting; leave it out to forbid it.
     * Authors always may; edit mode sets it on a widget without nodes.
     */
    @property({ type: Boolean, attribute: true, reflect: true }) accessor allowDeleting = false;

    @state() accessor selection: ReadonlySet<string> = new Set();
    @state() accessor editingTitle: string | null = null;

    #state?: unknown;
    #graph: Graph = { nodes: [], connections: [] };
    #fallback?: Graph;
    #lastPermissions = "";
    // Moving or selecting nodes renders again without changing what the hashes depend on.
    #flow?: { signature: string; flow: Flow };

    /**
     * The graph from the data block, in the shape the editor works with: unknown nodes and connections that break the wiring rules
     * are dropped, missing fields get their defaults and the channels of the hash functions follow their connections.
     * Without nodes the default pipeline shows.
     */
    get graph(): Graph {
        const stored = this.#data.get().editorState;
        if (stored !== this.#state) {
            this.#state = stored;
            this.#graph = normalize(stored);
        }
        return this.#graph.nodes.length ? this.#graph : (this.#fallback ??= defaultGraph());
    }

    /** What the hashes depend on is computed once per change; moving or selecting nodes reuses it. */
    #currentFlow(graph: Graph): Flow {
        const signature = flowSignature(graph);
        if (this.#flow?.signature !== signature) this.#flow = { signature, flow: evaluate(graph) };
        return this.#flow.flow;
    }

    protected willUpdate(changed: PropertyValues<this>) {
        super.willUpdate(changed);
        const graph = this.graph;
        const first = graph.nodes.find((node) => node.label === "HashValue");
        const shown = first ? this.#currentFlow(graph).get(first.id)?.display : "";
        this.#hash.set(!shown || shown === "Error" ? "" : shown);
    }

    /**
     * Import handler for `.json`: a file shaped like `editorState` in the data block, `{"nodes":[…],"connections":[…]}`.
     * The whole file is checked first: it needs a node, and every node a unique id and a known kind. The returned function
     * replaces the graph; wires that break the rules are dropped.
     */
    async importJson([file]: File[]) {
        await checkFileSize(this, file);
        const graph = readFlow(await file.text());
        if (typeof graph === "string") {
            throw new Error({
                "not-json": this.msg("The file is not valid JSON.", { desc: "Error when importing a hash flow file" }),
                "not-a-flow": this.msg("The file does not hold a hash flow: expected an object with a list of nodes.", { desc: "Error when importing a hash flow file" }),
                "no-nodes": this.msg("The hash flow has no nodes.", { desc: "Error when importing a hash flow file" }),
                "bad-node": this.msg("Every node needs a unique id and one of the kinds Key, Salt, HashFunction or HashValue.", { desc: "Error when importing a hash flow file" }),
            }[graph]);
        }
        return () => {
            this.#change(() => {
                this.#commit(graph);
                this.selection = new Set();
                this.editingTitle = null;
            });
            void this.updateComplete.then(() => this.isConnected && this.zoomToNodes());
        };
    }

    /** Export handler for `application/json`: `hash-flow.json` with the current graph, shaped like `editorState`, including the default pipeline of an untouched widget. */
    exportJson() {
        return new File([writeFlow(this.graph)], "hash-flow.json", { type: "application/json" });
    }

    #listeners?: AbortController;

    // A WebGL canvas can print blank or stale at paper width, so the graph is drawn once more as a static picture for paper.
    #beforePrint = () => {
        const container = this.renderRoot.querySelector<HTMLElement>(".widget-container");
        const picture = this.renderRoot.querySelector<HTMLElement>(".print-picture");
        if (!container || !picture) return;
        const graph = this.graph;
        const flow = this.#flow?.flow ?? evaluate(graph);
        const scale = this.#viewport.scale || 1;
        const nodes: PrintNode[] = [];
        const wires: PrintWire[] = [];
        const places = new Map<string, { x: number; y: number }>();
        for (const node of graph.nodes) {
            const element = this.renderRoot.querySelector<HTMLElement>(`ww-node[data-ww-key="${node.id}"]`);
            if (!element) continue;
            const box = element.getBoundingClientRect();
            const width = element.offsetWidth;
            const height = element.offsetHeight;
            for (const port of element.querySelectorAll<HTMLElement>("[data-ww-port]")) {
                const at = port.getBoundingClientRect();
                places.set(`${node.id}:${port.dataset.wwPort}`, { x: node.x + (at.left + at.width / 2 - box.left) / scale, y: node.y + (at.top + at.height / 2 - box.top) / scale });
            }
            const shown = flow.get(node.id);
            const text = node.label === "Key" ? node.value || ""
                : node.label === "Salt" ? `${this.msg("Salt text", { desc: "Label of the field showing the generated salt" })}: ${node.saltValue || ""}\n${(shown?.incoming || "") + (node.saltValue || "")}`
                : node.label === "HashFunction" ? hash_algorithm_labels[node.selectedFunction || "sha256"] ?? node.selectedFunction ?? ""
                : shown?.display === "Error" ? this.msg("Error", { desc: "Shown instead of a hash value when hashing fails" }) : shown?.display || "";
            nodes.push({ kind: NODE_CLASS[node.label], title: displayNodeTitle(node.label, node.customTitle, this.msg), x: node.x, y: node.y, width, height, text });
        }
        for (const connection of graph.connections) {
            const from = places.get(`${connection.source}:${connection.sourceOutput}`);
            const to = places.get(`${connection.target}:${connection.targetInput}`);
            if (from && to) wires.push({ x1: from.x, y1: from.y, x2: to.x, y2: to.y });
        }
        renderPrintPicture(picture, nodes, wires);
        container.dataset.print = "";
    };

    #afterPrint = () => {
        const container = this.renderRoot.querySelector<HTMLElement>(".widget-container");
        if (container) delete container.dataset.print;
        const picture = this.renderRoot.querySelector<HTMLElement>(".print-picture");
        if (picture) renderPrintPicture(picture, [], []);
    };

    disconnectedCallback() {
        super.disconnectedCallback();
        this.#listeners?.abort();
        this.#listeners = undefined;
    }

    connectedCallback() {
        this.#listeners = new AbortController();
        this.addEventListener("ww-viewportfit", this.#refitControls, { signal: this.#listeners.signal });
        this.ownerDocument.defaultView?.addEventListener("beforeprint", this.#beforePrint, { signal: this.#listeners.signal });
        this.ownerDocument.defaultView?.addEventListener("afterprint", this.#afterPrint, { signal: this.#listeners.signal });
        const rawLegacyState = this.getAttribute("editorstate");
        let legacyEditorState: Partial<Graph> | undefined;
        if (rawLegacyState !== null) {
            try { legacyEditorState = JSON.parse(rawLegacyState); }
            catch { legacyEditorState = undefined; }
        }
        super.connectedCallback();
        if (this.#data.get().editorState) this.removeAttribute("editorstate");
        else if (legacyEditorState?.nodes) {
            this.#data.set({ editorState: legacyEditorState });
            this.removeAttribute("editorstate");
        }
        const isEmpty = !this.#data.get().editorState?.nodes?.length;

        if (this.#permissions.editing && isEmpty) {
            if (!this.hasAttribute("allowadding")) this.allowAdding = true;
            if (!this.hasAttribute("allowdeleting")) this.allowDeleting = true;
        }
    }

    async firstUpdated() {
        await this.#scene.ready;
        if (!this.isConnected) return;
        if (!this.#graph.nodes.length) this.#data.set({ editorState: this.graph });
        this.zoomToNodes();
    }

    protected updated(changed: PropertyValues<this>) {
        // The permissions follow the authored attributes and the mode; the view is fitted again when they change.
        const permissions = `${this.#permissions.can("allowAdding")}${this.#permissions.can("allowDeleting")}`;
        if (permissions !== this.#lastPermissions) {
            if (this.#lastPermissions) this.zoomToNodes();
            this.#lastPermissions = permissions;
        }
        if (changed.has("editingTitle") && this.editingTitle) {
            const input = this.renderRoot.querySelector<HTMLInputElement>(".title-input");
            input?.focus();
            input?.select();
        }
    }

    /** Fits the view to the nodes, beside the drawer if it is open. */
    zoomToNodes() {
        if (!this.graph.nodes.length) return;
        void this.#viewport.fit();
    }

    // On resize the heading and socket rows may wrap. Refit after measurement until the zoom settles.
    #refitControls = async (event: Event) => {
        const { detail } = event as CustomEvent<ViewportFitDetail>;
        if (detail.reason !== "follow") return;
        let { x, y, scale } = detail;
        for (let pass = 0; pass < 3; pass++) {
            await new Promise(resolve => requestAnimationFrame(resolve));
            if (!this.isConnected || this.#viewport.x !== x || this.#viewport.y !== y || this.#viewport.scale !== scale) return;
            const next = await this.#viewport.fit();
            if (next.scale === scale) return;
            ({ x, y, scale } = next);
        }
    };

    get #drawerWidth() {
        const size = parseFloat(this.#drawer ? getComputedStyle(this.#drawer).getPropertyValue("--size") : "");
        return Number.isFinite(size) ? size : DRAWER_WIDTH;
    }

    get #drawer() {
        return this.renderRoot.querySelector<SlDrawer>("#drawer");
    }

    /** Widget action: removes the selected nodes with their connections, and the selected connections. */
    deleteSelection() {
        if (!this.#permissions.can("allowDeleting") || this.selection.size === 0) return;
        const gone = this.selection;
        this.#change(() => {
            let graph = this.graph;
            for (const connection of graph.connections) if (gone.has(connectionKey(connection))) graph = disconnect(graph, connection);
            this.#commit(removeNodes(graph, gone));
            this.selection = new Set();
        });
    }

    #commit(graph: Graph) {
        this.#data.set({ editorState: graph });
    }

    /** Changes the graph as one undo step. The step lasts until the render, which writes the block. */
    #change(change: () => void) {
        transaction(this, async () => {
            change();
            await this.updateComplete;
        });
    }

    #patch(id: string, change: Partial<GraphNode>) {
        this.#commit(normalize(updateNode(this.graph, id, change)));
    }

    #deleteNode(id: string) {
        if (!this.#permissions.can("allowDeleting")) return;
        this.#change(() => {
            this.#commit(removeNodes(this.graph, new Set([id])));
            this.selection = new Set([...this.selection].filter((key) => key !== id));
        });
    }

    #select(event: CustomEvent<SelectDetail>) {
        if (!event.defaultPrevented) this.selection = new Set(event.detail.keys);
    }

    #move(event: CustomEvent<MoveDetail>) {
        const moved = new Map(event.detail.items.map((item) => [item.key, item]));
        this.#commit({ ...this.graph, nodes: this.graph.nodes.map((node) => (moved.has(node.id) ? { ...node, x: moved.get(node.id)!.x, y: moved.get(node.id)!.y } : node)) });
    }

    // Enlarging the sockets can put the next free channel outside Scene's snap radius.
    // With multiple channels, a drop on an occupied input still uses the nearest free one.
    #wire(detail: ConnectDetail | ReconnectDetail) {
        const { from, to, target, pointer } = detail;
        if (to.includes(":")) return wireOf(from, to);
        const occupied = new Set(this.graph.connections.filter(wire => wire.target === to).map(wire => wire.targetInput));
        if ("previous" in detail) {
            const previous = wireOf(detail.previous.from, detail.previous.to);
            if (previous.target === to) occupied.delete(previous.targetInput);
        }
        const inputs = Array.from(target.querySelectorAll<HTMLElement>(".inputs [data-ww-port]"),
            port => ({ key: port.dataset.wwPort!, box: port.getBoundingClientRect() }));
        if (pointer) {
            const { clientX, clientY } = pointer;
            const hit = inputs.some(({ box }) =>
                clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom);
            if (!hit) return null;
            const distance = (box: DOMRect) => Math.abs(clientY - box.top - box.height / 2);
            inputs.sort((a, b) => distance(a.box) - distance(b.box));
        }
        const input = inputs.find(({ key }) => !occupied.has(key));
        return input ? wireOf(from, `${to}:${input.key}`) : null;
    }

    #reconnect(event: CustomEvent<ReconnectDetail>) {
        const { previous } = event.detail;
        const wire = this.#wire(event.detail);
        if (!wire) return void event.preventDefault();
        const graph = reconnect(this.graph, wireOf(previous.from, previous.to), wire);
        if (graph === this.graph) return void event.preventDefault();
        this.#commit(graph);
    }

    #disconnect(event: CustomEvent<DisconnectDetail>) {
        this.#commit(disconnect(this.graph, wireOf(event.detail.from, event.detail.to)));
    }

    #connect(event: CustomEvent<ConnectDetail>) {
        const wire = this.#wire(event.detail);
        if (!wire) return void event.preventDefault();
        const graph = connect(this.graph, wire);
        if (graph === this.graph) return void event.preventDefault();
        this.#commit(graph);
    }

    // The node is centred where the dock entry was dropped. Drag reports its top-left corner as a world point.
    #drop(event: CustomEvent<DragCommitDetail>) {
        const { item, key, x, y } = event.detail;
        if (!key || x === null || y === null || !NODE_LABELS.includes(key as NodeLabel)) return;
        const label = key as NodeLabel;
        const { scale } = this.#viewport;
        const point = { x: x + item.offsetWidth / 2 / scale, y: y + item.offsetHeight / 2 / scale };
        const node = createNode(label, point.x - NODE_WIDTH[label] / 2, point.y - 100);
        transaction(this, async () => {
            this.#commit(normalize({ ...this.graph, nodes: [...this.graph.nodes, node] }));
            await this.updateComplete;
            // Its size is known once it is drawn, and the node is centred on the drop point.
            const element = this.renderRoot.querySelector<HTMLElement>(`ww-node[data-ww-key="${node.id}"]`);
            if (!element) return;
            this.#patch(node.id, { x: point.x - element.offsetWidth / 2, y: point.y - element.offsetHeight / 2 });
            await this.updateComplete;
        });
    }

    #toggleDock() {
        if (!this.#permissions.can("allowAdding")) return;
        const drawer = this.#drawer;
        if (!drawer) return;
        if (drawer.open) drawer.hide();
        else drawer.show();
        this.zoomToNodes();
    }

    #editTitle(id: string) {
        if (this.#permissions.editing) this.editingTitle = id;
    }

    #setTitle(id: string, value: string) {
        if (this.editingTitle !== id) return;
        this.editingTitle = null;
        this.#change(() => this.#patch(id, { customTitle: value }));
    }

    #titleKey(event: KeyboardEvent, id: string) {
        event.stopPropagation();
        if (event.isComposing || event.defaultPrevented) return;
        if (event.key === "Enter") this.#setTitle(id, (event.target as HTMLInputElement).value);
        else if (event.key === "Escape") this.editingTitle = null;
    }

    // The title is a button for the keyboard in edit mode.
    #titleButton(event: KeyboardEvent, id: string) {
        if (event.key !== "Enter" && event.key !== "F2") return;
        event.preventDefault();
        event.stopPropagation();
        this.#editTitle(id);
    }

    #regenerateSalt(id: string) {
        this.#change(() => this.#patch(id, { saltValue: Math.random().toString(36).substring(2, 9) }));
    }

    #content(node: GraphNode, flow: Flow) {
        switch (node.label) {
            case "Key":
                return html`<key-node .value=${node.value || ""} @val-change=${(event: CustomEvent) => this.#patch(node.id, { value: event.detail.value })}></key-node>`;
            case "HashFunction":
                return html`<hash-function-node .value=${node.selectedFunction || "sha256"} @val-change=${(event: CustomEvent) => this.#patch(node.id, { selectedFunction: event.detail.value })}></hash-function-node>`;
            case "HashValue":
                return html`<hash-value-node .value=${flow.get(node.id)?.display || ""}></hash-value-node>`;
            case "Salt":
                return html`<salt-node .salt=${node.saltValue || ""} .incoming=${flow.get(node.id)?.incoming || ""} @refresh=${() => this.#regenerateSalt(node.id)}></salt-node>`;
        }
    }

    #socket(node: GraphNode, key: string, side: "input" | "output", title: string) {
        // Scene makes outputs keyboard buttons. Inputs are labelled destinations for a wire.
        return html`<div class="socket-row" title=${key}>
            ${side === "input"
                ? html`<span class="socket" role="img" data-ww-port=${key} aria-label=${`${title}: ${this.msg("Input", { desc: "Label of a socket that takes a wire" })} ${key}`} data-ww-accept=${acceptedKinds(node)} data-ww-capacity="1" data-ww-side="left"></span>`
                : html`<span class="socket" data-ww-port=${key} aria-label=${`${title}: ${this.msg("Output", { desc: "Label of a socket that starts a wire" })} ${key}`} data-ww-link=${linkKind(node)} data-ww-capacity="1" data-ww-side="right"></span>`}
        </div>`;
    }

    #node(node: GraphNode, flow: Flow) {
        const { inputs, outputs } = ports(node);
        const title = displayNodeTitle(node.label, node.customTitle, this.msg);
        return html`
            <ww-node class="node ${NODE_CLASS[node.label]}" part="node" data-ww-accept=${node.label === "HashFunction" && inputs.length > 1 ? acceptedKinds(node) : nothing} data-ww-key=${node.id} x=${node.x} y=${node.y} selectable movable ?selected=${this.selection.has(node.id)}>
                <div class="node-heading">
                    <div class="title" part="title" @click=${() => this.#editTitle(node.id)}
                        tabindex=${this.#permissions.editing && this.editingTitle !== node.id ? 0 : nothing} role=${this.#permissions.editing && this.editingTitle !== node.id ? "button" : nothing}
                        aria-label=${this.#permissions.editing && this.editingTitle !== node.id ? this.msg("Rename node", { desc: "Label of the node title, which a click or Enter turns into a text field" }) + ": " + title : nothing}
                        @keydown=${(event: KeyboardEvent) => this.#permissions.editing && this.editingTitle !== node.id && event.target === event.currentTarget && this.#titleButton(event, node.id)}>
                        ${this.editingTitle === node.id
                            ? html`<input class="title-input" aria-label=${this.msg("Node title", { desc: "Label of the text field for renaming a node" })} .value=${title} @blur=${(event: Event) => this.#setTitle(node.id, (event.target as HTMLInputElement).value)} @keydown=${(event: KeyboardEvent) => this.#titleKey(event, node.id)} @pointerdown=${(event: Event) => event.stopPropagation()} />`
                            : html`<span>${title}</span>`}
                    </div>
                    ${this.#permissions.can("allowDeleting")
                        ? html`<sl-tooltip content=${this.msg("Delete node")} placement="top-start">
                            <button type="button" class="delete-button tool" aria-label=${this.msg("Delete node")} @pointerdown=${(event: Event) => event.stopPropagation()} @keydown=${(event: Event) => event.stopPropagation()} @click=${() => this.#deleteNode(node.id)}><sl-icon src=${IconTrash}></sl-icon></button>
                        </sl-tooltip>`
                        : nothing}
                </div>
                ${this.#content(node, flow)}
                <div class="socket-container">
                    <div class="inputs">${inputs.map((key) => this.#socket(node, key, "input", title))}</div>
                    <div class="outputs">${outputs.map((key) => this.#socket(node, key, "output", title))}</div>
                </div>
            </ww-node>`;
    }

    render() {
        const graph = this.graph;
        const flow = this.#currentFlow(graph);
        const deletable = this.#permissions.can("allowDeleting");
        return html`
            <div class="responsive"><div class="widget-container">
                <div class="pill pill-center"><span class="instruction">${this.msg("Hash Editor")}</span></div>
                <div class="pill pill-right">
                    <sl-tooltip content=${this.msg("Toggle node menu")} data-ww-can="allowAdding">
                        <button type="button" class="tool" aria-label=${this.msg("Toggle node menu")} aria-expanded=${this.#drawer?.open ? "true" : "false"} @click=${() => this.#toggleDock()}><sl-icon src=${IconLayoutSidebar}></sl-icon></button>
                    </sl-tooltip>
                    <sl-tooltip content=${this.msg("Focus on nodes")}>
                        <button type="button" class="tool" aria-label=${this.msg("Focus on nodes")} @click=${() => this.zoomToNodes()}><sl-icon src=${IconFocus2}></sl-icon></button>
                    </sl-tooltip>
                </div>

                <sl-drawer label=${this.msg("Tools", { desc: "Title of the drawer listing the draggable nodes" })} id="drawer" placement="start" class="drawer-dock" contained no-header ?open=${this.#permissions.can("allowAdding")}>
                    <editor-dock>
                        <sl-tooltip content=${this.msg("Required node for Hashing")} placement="right-end" hoist>
                            <div class="dock-item key" data-ww-drag="node" data-ww-drag-via="pointer keyboard" data-ww-drag-effect="copy" data-ww-key="Key">${nodeTitle("Key", this.msg)}</div>
                        </sl-tooltip>
                        <sl-tooltip content=${this.msg("Optional node for Salting")} placement="right-end" hoist>
                            <div class="dock-item salt" data-ww-drag="node" data-ww-drag-via="pointer keyboard" data-ww-drag-effect="copy" data-ww-key="Salt">${nodeTitle("Salt", this.msg)}</div>
                        </sl-tooltip>
                        <sl-tooltip content=${this.msg("Required node for Hashing")} placement="right-end" hoist>
                            <div class="dock-item hash-function" data-ww-drag="node" data-ww-drag-via="pointer keyboard" data-ww-drag-effect="copy" data-ww-key="HashFunction">${nodeTitle("HashFunction", this.msg)}</div>
                        </sl-tooltip>
                        <sl-tooltip content=${this.msg("Required node for Hashing")} placement="right-end" hoist>
                            <div class="dock-item hash-value" data-ww-drag="node" data-ww-drag-via="pointer keyboard" data-ww-drag-effect="copy" data-ww-key="HashValue">${nodeTitle("HashValue", this.msg)}</div>
                        </sl-tooltip>
                    </editor-dock>
                </sl-drawer>

                <div class="print-picture" part="canvas"></div>
                <div class="stage" part="canvas" tabindex="0" data-ww-drop="node" data-ww-drop-position="point" data-ww-drop-space="world" @ww-dragcommit=${this.#drop}>
                    <ww-scene select="multiple" connect-click data-ww-viewport="canvas" data-ww-viewport-zoom="0.1 1" background="dots" background-spacing="30" aria-label=${this.msg("Hash Editor")}
                        @ww-select=${this.#select} @ww-move=${this.#move} @ww-connect=${this.#connect} @ww-reconnect=${this.#reconnect} @ww-disconnect=${this.#disconnect}>
                        ${graph.connections.map((connection) => html`
                            <ww-path data-ww-key=${connectionKey(connection)} from="${connection.source}:${connection.sourceOutput}" to="${connection.target}:${connection.targetInput}" route="curve" rewire="from to"
                                ?selectable=${deletable} ?selected=${this.selection.has(connectionKey(connection))}></ww-path>`)}
                        ${graph.nodes.map((node) => this.#node(node, flow))}
                    </ww-scene>
                </div>
            </div></div>
        `;
    }
}
