const GLOBE_EARTH_RADIUS = 1.55;
const GLOBE_ZOOM_LANDED = 1.5515;
const GLOBE_TRAVEL_DURATION = 4200;
const GLOBE_ALIGN_DURATION = 1100;
const GLOBE_TRACK_RED_HEX = 0xff2638;
const GLOBE_TRACK_RED_CSS = "#ff2638";
const GLOBE_TEXTURE_BASE = "https://threejs.org/examples/textures/planets/";
const GLOBE_FLAG_URL = "https://flagcdn.com/w160/";
const GLOBE_THREE_URL =
    "https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js";

const GLOBE_FALLBACK_COORDINATES = {
    australia: [-37.8497, 144.968],
    china: [31.3389, 121.2197],
    japan: [34.8431, 136.541],
    bahrain: [26.0325, 50.5106],
    "saudi-arabia": [21.6319, 39.1044],
    miami: [25.9581, -80.2389],
    canada: [45.5006, -73.5225],
    monaco: [43.7347, 7.4206],
    spain: [41.57, 2.2611],
    austria: [47.2197, 14.7647],
    "great-britain": [52.0786, -1.0169],
    belgium: [50.4372, 5.9714],
    hungary: [47.5789, 19.2486],
    netherlands: [52.3888, 4.5409],
    italy: [45.6156, 9.2811],
    azerbaijan: [40.3725, 49.8533],
    singapore: [1.2914, 103.864],
    "united-states": [30.1328, -97.6411],
    mexico: [19.4042, -99.0907],
    brazil: [-23.7014, -46.6978],
    "las-vegas": [36.1147, -115.1728],
    qatar: [25.49, 51.4542],
    "united-arab-emirates": [24.4672, 54.6031],
    portugal: [37.227, -8.6267],
    turkey: [40.9517, 29.405],
    malaysia: [2.7606, 101.7375],
    germany: [49.3278, 8.5658],
};

const GLOBE_COUNTRY_CODES = {
    australia: "au",
    china: "cn",
    japan: "jp",
    bahrain: "bh",
    "saudi-arabia": "sa",
    miami: "us",
    canada: "ca",
    monaco: "mc",
    "barcelona-catalunya": "es",
    spain: "es",
    austria: "at",
    "great-britain": "gb",
    belgium: "be",
    hungary: "hu",
    netherlands: "nl",
    italy: "it",
    azerbaijan: "az",
    singapore: "sg",
    "united-states": "us",
    mexico: "mx",
    brazil: "br",
    "las-vegas": "us",
    qatar: "qa",
    "united-arab-emirates": "ae",
    portugal: "pt",
    turkey: "tr",
    malaysia: "my",
    germany: "de",
};

class GlobeDom {
    static element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = text;
        return node;
    }

    static button(className, label, ariaLabel) {
        const node = GlobeDom.element("button", className, label);
        node.type = "button";
        if (ariaLabel) node.setAttribute("aria-label", ariaLabel);
        return node;
    }
}

class GlobeMath {
    static toVector(lat, lon, radius = GLOBE_EARTH_RADIUS * 1.0005) {
        const phi = ((90 - lat) * Math.PI) / 180;
        const theta = ((lon + 180) * Math.PI) / 180;
        return new THREE.Vector3(
            -radius * Math.sin(phi) * Math.cos(theta),
            radius * Math.cos(phi),
            radius * Math.sin(phi) * Math.sin(theta),
        );
    }

    static clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }

    static lerp(a, b, t) {
        return a + (b - a) * t;
    }

    static smoothstep(edge0, edge1, value) {
        const t = GlobeMath.clamp((value - edge0) / (edge1 - edge0), 0, 1);
        return t * t * (3 - 2 * t);
    }

    static easeInOutCubic(t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }

    static easeInOutSine(t) {
        return -(Math.cos(Math.PI * t) - 1) / 2;
    }
}

class GlobeLoader {
    static loadScript(src) {
        return new Promise((resolve, reject) => {
            const existing = document.querySelector(
                `script[data-three-src="${src}"]`,
            );

            if (existing) {
                if (existing.dataset.loaded === "true") {
                    resolve();
                    return;
                }
                existing.addEventListener("load", resolve, { once: true });
                existing.addEventListener("error", reject, { once: true });
                return;
            }

            const script = document.createElement("script");
            script.src = src;
            script.async = true;
            script.dataset.threeSrc = src;
            script.onload = () => {
                script.dataset.loaded = "true";
                resolve();
            };
            script.onerror = reject;
            document.head.appendChild(script);
        });
    }

    static async loadThree() {
        await GlobeLoader.loadScript(GLOBE_THREE_URL);
        if (!window.THREE) {
            throw new Error("Three.js initialization failed");
        }
    }
}

class GlobeTextures {
    static softCircle() {
        if (GlobeTextures.softCache) return GlobeTextures.softCache;

        const canvas = document.createElement("canvas");
        canvas.width = 64;
        canvas.height = 64;
        const ctx = canvas.getContext("2d");
        const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
        gradient.addColorStop(0, "rgba(255,255,255,1)");
        gradient.addColorStop(0.35, "rgba(255,255,255,0.55)");
        gradient.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 64, 64);

        GlobeTextures.softCache = new THREE.CanvasTexture(canvas);
        return GlobeTextures.softCache;
    }

    static fallbackFlag(code) {
        const canvas = document.createElement("canvas");
        canvas.width = 160;
        canvas.height = 107;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#273241";
        ctx.fillRect(0, 0, 160, 107);
        ctx.fillStyle = "#f4f5f7";
        ctx.font = "700 44px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(code).toUpperCase(), 80, 54);
        return canvas;
    }
}

class GlobeStarField {
    constructor() {
        this.group = new THREE.Group();
        this.layers = [
            this.createLayer(2600, 1.7, 0.85),
            this.createLayer(320, 3.4, 1),
        ];
        this.layers.forEach((layer) => this.group.add(layer));
    }

    createLayer(count, size, opacity) {
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const palette = [
            new THREE.Color(0xffffff),
            new THREE.Color(0xdbeafe),
            new THREE.Color(0xfef3c7),
            new THREE.Color(0xbae6fd),
        ];

        for (let i = 0; i < count; i++) {
            const radius = 70 + Math.random() * 80;
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
            positions[i * 3 + 1] = radius * Math.cos(phi);
            positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

            const color = palette[i % palette.length];
            const luminance = 0.5 + Math.random() * 0.5;
            colors[i * 3] = color.r * luminance;
            colors[i * 3 + 1] = color.g * luminance;
            colors[i * 3 + 2] = color.b * luminance;
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute(
            "position",
            new THREE.BufferAttribute(positions, 3),
        );
        geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

        return new THREE.Points(
            geometry,
            new THREE.PointsMaterial({
                size,
                sizeAttenuation: false,
                map: GlobeTextures.softCircle(),
                vertexColors: true,
                transparent: true,
                opacity,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
            }),
        );
    }

    update(now) {
        this.group.rotation.y = now * 0.000004;
        this.layers[1].material.opacity = 0.75 + 0.25 * Math.sin(now * 0.0012);
    }
}

class GlobeSatelliteTiles {
    static chooseGrid(lat, bounds) {
        if (!bounds) return { zoom: 15, radius: 7 };

        const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
        const spanLon = Math.max(0.015, bounds.maxLon - bounds.minLon);
        const spanLat = Math.max(0.015, bounds.maxLat - bounds.minLat);

        for (const zoom of [15, 14, 13]) {
            const tileDeg = 360 / Math.pow(2, zoom);
            const need =
                Math.max(spanLon / tileDeg, spanLat / (tileDeg * cosLat)) * 2.8;
            const radius = Math.max(6, Math.min(8, Math.ceil(need / 2) + 1));
            if (radius <= 8 || zoom === 13) return { zoom, radius };
        }

        return { zoom: 13, radius: 8 };
    }

    static getPrimaryTrackRings(lines) {
        if (!Array.isArray(lines) || !lines.length) return [];

        const scored = lines
            .filter((ring) => Array.isArray(ring) && ring.length >= 2)
            .map((ring) => {
                let length = 0;
                for (let i = 1; i < ring.length; i++) {
                    const a = ring[i - 1];
                    const b = ring[i];
                    if (!Array.isArray(a) || !Array.isArray(b)) continue;
                    const dx = Number(b[0]) - Number(a[0]);
                    const dy = Number(b[1]) - Number(a[1]);
                    if (Number.isFinite(dx) && Number.isFinite(dy)) {
                        length += Math.hypot(dx, dy);
                    }
                }
                const first = ring[0];
                const last = ring[ring.length - 1];
                const closeGap =
                    Array.isArray(first) && Array.isArray(last)
                        ? Math.hypot(
                              Number(last[0]) - Number(first[0]),
                              Number(last[1]) - Number(first[1]),
                          )
                        : Infinity;
                const isClosed = closeGap < length * 0.05;
                return { ring, length, isClosed };
            })
            .filter((item) => item.length > 0);

        if (!scored.length) return [];

        const closedRings = scored.filter((item) => item.isClosed);
        const pool = closedRings.length ? closedRings : scored;
        pool.sort((a, b) => b.length - a.length);

        return [pool[0].ring];
    }

    static loadTile(x, y, z) {
        const urls = [
            `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
            `https://basemaps.cartocdn.com/dark_all/${z}/${x}/${y}@2x.png`,
            `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
        ];

        return new Promise((resolve) => {
            let index = 0;
            const tryNext = () => {
                if (index >= urls.length) {
                    resolve(null);
                    return;
                }
                const image = new Image();
                image.crossOrigin = "anonymous";
                image.onload = () => resolve(image);
                image.onerror = () => {
                    index++;
                    tryNext();
                };
                image.src = urls[index];
            };
            tryNext();
        });
    }

    static drawGeoJsonOnMap(
        ctx,
        lines,
        bounds,
        width,
        height,
        highlightColor = GLOBE_TRACK_RED_CSS,
    ) {
        const primaryRings = GlobeSatelliteTiles.getPrimaryTrackRings(lines);
        if (!primaryRings.length || !bounds) return;

        const { minLon, maxLon, minLat, maxLat } = bounds;
        const lonSpan = maxLon - minLon;
        const latSpan = maxLat - minLat;
        if (!lonSpan || !latSpan) return;

        const toPx = (lon, lat) => [
            ((lon - minLon) / lonSpan) * width,
            ((maxLat - lat) / latSpan) * height,
        ];

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        primaryRings.forEach((ring) => {
            ctx.beginPath();
            let started = false;
            ring.forEach((coord) => {
                if (!Array.isArray(coord) || coord.length < 2) return;
                const lon = Number(coord[0]);
                const lat = Number(coord[1]);
                if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
                const [px, py] = toPx(lon, lat);
                if (!started) {
                    ctx.moveTo(px, py);
                    started = true;
                } else {
                    ctx.lineTo(px, py);
                }
            });
            if (!started) return;

            ctx.strokeStyle = highlightColor;
            ctx.lineWidth = Math.max(2.4, width * 0.00065);
            ctx.stroke();
        });

        ctx.restore();
    }

    static async build(lat, lon, zoom, gridRadius, geoJsonLines = []) {
        const n = Math.pow(2, zoom);
        const latRad = (lat * Math.PI) / 180;
        const centerX = Math.floor(((lon + 180) / 360) * n);
        const centerY = Math.floor(
            ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) /
                2) *
                n,
        );

        const tileSize = 256;
        const dim = (gridRadius * 2 + 1) * tileSize;
        const canvas = document.createElement("canvas");
        canvas.width = dim;
        canvas.height = dim;
        const ctx = canvas.getContext("2d");

        const tileToLon = (x, z) => (x / Math.pow(2, z)) * 360 - 180;
        const tileToLat = (y, z) => {
            const p = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
            return (
                (180 / Math.PI) * Math.atan(0.5 * (Math.exp(p) - Math.exp(-p)))
            );
        };

        const bounds = {
            minLon: tileToLon(centerX - gridRadius, zoom),
            maxLon: tileToLon(centerX + gridRadius + 1, zoom),
            maxLat: tileToLat(centerY - gridRadius, zoom),
            minLat: tileToLat(centerY + gridRadius + 1, zoom),
        };

        const jobs = [];
        for (let dy = -gridRadius; dy <= gridRadius; dy++) {
            for (let dx = -gridRadius; dx <= gridRadius; dx++) {
                const px = (dx + gridRadius) * tileSize;
                const py = (dy + gridRadius) * tileSize;
                jobs.push(
                    GlobeSatelliteTiles.loadTile(
                        centerX + dx,
                        centerY + dy,
                        zoom,
                    ).then((image) => {
                        if (!image) return false;
                        ctx.drawImage(image, px, py, tileSize, tileSize);
                        return true;
                    }),
                );
            }
        }

        const results = await Promise.all(jobs);
        if (!results.some(Boolean)) return null;

        GlobeSatelliteTiles.drawGeoJsonOnMap(
            ctx,
            geoJsonLines,
            bounds,
            dim,
            dim,
            GLOBE_TRACK_RED_CSS,
        );

        ctx.globalCompositeOperation = "destination-in";
        const horizontal = ctx.createLinearGradient(0, 0, dim, 0);
        horizontal.addColorStop(0, "rgba(0,0,0,0)");
        horizontal.addColorStop(0.1, "rgba(0,0,0,1)");
        horizontal.addColorStop(0.9, "rgba(0,0,0,1)");
        horizontal.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = horizontal;
        ctx.fillRect(0, 0, dim, dim);

        const vertical = ctx.createLinearGradient(0, 0, 0, dim);
        vertical.addColorStop(0, "rgba(0,0,0,0)");
        vertical.addColorStop(0.1, "rgba(0,0,0,1)");
        vertical.addColorStop(0.9, "rgba(0,0,0,1)");
        vertical.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = vertical;
        ctx.fillRect(0, 0, dim, dim);
        ctx.globalCompositeOperation = "source-over";

        return { canvas, bounds };
    }
}

class GlobeFlagLayer {
    constructor(parent, items) {
        this.width = 0.09;
        this.height = 0.06;
        this.poleHeight = 0.1;
        this.group = new THREE.Group();
        parent.add(this.group);
        this.loader = new THREE.TextureLoader();
        this.loader.setCrossOrigin("anonymous");
        this.textures = new Map();
        this.local = new THREE.Vector3();
        this.flags = items.map((item) => this.createFlag(item)).filter(Boolean);
    }

    resolveCountryCode(race) {
        const location = (race.circuitLocation || "").toLowerCase();
        const circuit = (race.circuitOfficialName || "").toLowerCase();

        if (circuit.includes("sepang") || location.includes("malaysia"))
            return "my";
        if (circuit.includes("madring") || location === "madrid") return "es";

        return GLOBE_COUNTRY_CODES[race.slug] || null;
    }

    getTexture(code) {
        if (this.textures.has(code)) return this.textures.get(code);

        const texture = this.loader.load(
            `${GLOBE_FLAG_URL}${code}.png`,
            undefined,
            undefined,
            () => {
                texture.image = GlobeTextures.fallbackFlag(code);
                texture.needsUpdate = true;
            },
        );
        texture.anisotropy = 8;
        this.textures.set(code, texture);
        return texture;
    }

    createFlag(item) {
        const code = this.resolveCountryCode(item.race);
        if (!code) return null;

        const point = GlobeMath.toVector(
            item.lat,
            item.lon,
            GLOBE_EARTH_RADIUS * 1.001,
        );
        const root = new THREE.Group();
        root.position.copy(point);
        root.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 0, 1),
            point.clone().normalize(),
        );

        const poleGeometry = new THREE.CylinderGeometry(
            0.0016,
            0.0016,
            this.poleHeight,
            8,
        );
        poleGeometry.rotateX(Math.PI / 2);
        poleGeometry.translate(0, 0, this.poleHeight / 2);
        root.add(
            new THREE.Mesh(
                poleGeometry,
                new THREE.MeshBasicMaterial({ color: 0xe8edf3 }),
            ),
        );

        const cap = new THREE.Mesh(
            new THREE.SphereGeometry(0.0032, 10, 10),
            new THREE.MeshBasicMaterial({ color: 0xf2c66d }),
        );
        cap.position.z = this.poleHeight;
        root.add(cap);

        const geometry = new THREE.PlaneGeometry(
            this.width,
            this.height,
            10,
            6,
        );
        geometry.rotateX(Math.PI / 2);
        geometry.translate(
            this.width / 2,
            0,
            this.poleHeight - this.height / 2 - 0.004,
        );
        const count = geometry.attributes.position.count;
        geometry.setAttribute(
            "color",
            new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3),
        );

        const cloth = new THREE.Mesh(
            geometry,
            new THREE.MeshBasicMaterial({
                map: this.getTexture(code),
                vertexColors: true,
                side: THREE.DoubleSide,
            }),
        );
        cloth.frustumCulled = false;
        root.add(cloth);

        this.group.add(root);

        return {
            root,
            cloth,
            geometry,
            base: geometry.attributes.position.array.slice(),
            phase: Math.random() * Math.PI * 2,
        };
    }

    update(now, camera, visibility, scale) {
        this.group.visible = visibility > 0.01;
        if (!this.group.visible) return;

        this.flags.forEach((flag) => {
            flag.root.scale.setScalar(Math.max(visibility, 0.0001) * scale);

            this.local.copy(camera.position);
            flag.root.worldToLocal(this.local);
            flag.cloth.rotation.z = Math.atan2(this.local.x, -this.local.y);

            const positions = flag.geometry.attributes.position;
            const colors = flag.geometry.attributes.color;

            for (let i = 0; i < positions.count; i++) {
                const baseX = flag.base[i * 3];
                const baseZ = flag.base[i * 3 + 2];
                const u = baseX / this.width;
                const phase =
                    baseX * 48 - now * 0.005 + flag.phase + baseZ * 14;
                const shade = 0.88 + 0.3 * Math.cos(phase) * u;
                positions.setY(i, Math.sin(phase) * 0.0075 * u);
                colors.setXYZ(i, shade, shade, shade);
            }

            positions.needsUpdate = true;
            colors.needsUpdate = true;
        });
    }
}

class CalendarGlobe {
    constructor(calendar) {
        this.calendar = calendar;
        this.section = null;
        this.canvasHost = null;
        this.info = null;
        this.ui = {};

        this.races = [];
        this.validRaces = [];
        this.targetIndex = 0;
        this.active = 0;

        this.transition = null;
        this.cameraTransition = null;
        this.pendingActionAfterAlign = null;
        this.travel = null;
        this.circuitMapMode = false;
        this.autoEnabled = true;
        this.autoTimer = null;

        this.satPatchOpacity = 1;
        this.satPatchLoaded = false;
        this.satMeshes = [];
        this.patchRequestId = 0;
        this.patchCache = new Map();
        this.patchPending = new Map();

        this.markers = [];
        this.routeArcs = [];
        this.travelPaths = [];

        this.isDragging = false;
        this.dragLastX = 0;
        this.dragLastY = 0;
        this.dragVelX = 0;
        this.dragVelY = 0;
        this.targetCameraDist = null;

        this.lastFrame = performance.now();
        this.animate = this.animate.bind(this);
    }

    build() {
        const section = GlobeDom.element("section", "calendar-globe-section");

        const heading = GlobeDom.element("div", "calendar-globe-heading");
        const headingText = GlobeDom.element("div");
        headingText.append(
            GlobeDom.element(
                "span",
                "calendar-globe-eyebrow",
                "THE WORLD OF FORMULA 1",
            ),
            GlobeDom.element("h2", "", "Race destinations"),
        );
        heading.appendChild(headingText);

        const stage = GlobeDom.element("div", "calendar-globe-stage");
        this.canvasHost = GlobeDom.element("div", "calendar-globe-canvas");
        this.info = GlobeDom.element("div", "calendar-globe-info");

        this.ui.raceTitle = GlobeDom.element(
            "h3",
            "calendar-globe-race",
            "Loading circuits",
        );
        this.ui.raceLocation = GlobeDom.element("p", "calendar-globe-location");
        this.ui.track = GlobeDom.element("div", "calendar-globe-track");
        this.ui.prevButton = GlobeDom.button(
            "globe-prev",
            "‹",
            "Previous race",
        );
        this.ui.nextButton = GlobeDom.button("globe-next", "›", "Next race");
        this.ui.progress = GlobeDom.element("div", "globe-progress");
        this.ui.autoButton = GlobeDom.button(
            "globe-auto active",
            "AUTO TOUR · ON",
        );
        this.ui.mapButton = GlobeDom.button("globe-map-toggle", "CIRCUIT MAP");
        this.ui.flightStatus = GlobeDom.element(
            "span",
            "globe-flight-status",
            "",
        );

        const controls = GlobeDom.element("div", "calendar-globe-controls");
        controls.append(
            this.ui.prevButton,
            this.ui.progress,
            this.ui.nextButton,
        );

        const autoRow = GlobeDom.element("div", "globe-auto-row");
        autoRow.append(
            this.ui.autoButton,
            this.ui.mapButton,
            this.ui.flightStatus,
        );

        this.info.append(
            GlobeDom.element(
                "span",
                "calendar-globe-round",
                `SEASON ${this.calendar.data.year || ""}`,
            ),
            this.ui.raceTitle,
            this.ui.raceLocation,
            this.ui.track,
            controls,
            autoRow,
            GlobeDom.element(
                "span",
                "calendar-globe-hint",
                "FREE DRAG TO ROTATE · SCROLL TO ZOOM",
            ),
        );

        stage.append(this.canvasHost, this.info);
        section.append(heading, stage);
        this.section = section;
        return section;
    }

    async start() {
        this.races = this.calendar.data.races.filter((race) => !race.isTesting);
        if (!this.races.length) return;

        try {
            await GlobeLoader.loadThree();
            if (!this.canvasHost.isConnected) return;

            this.createRenderer();
            this.createLights();
            await this.createEarth();
            this.createRaceData();
            this.createRouteLayer();
            this.createFreeInput();
            this.bindControls();
            this.observeSize();

            this.active = 0;
            this.earthGroup.quaternion.copy(
                this.getFocusQuaternion(this.validRaces[0]),
            );
            const startDist = this.getLandingDistance(this.validRaces[0]);
            this.camera.position.set(0, 0, startDist);
            this.targetCameraDist = startDist;
            this.setCircuitMapMode(true);
            this.lastFrame = performance.now();
            this.animate();

            await this.loadCircuitTracks();
            if (!this.canvasHost.isConnected) return;

            await this.updateInfo();
            this.earthGroup.quaternion.copy(
                this.getFocusQuaternion(this.validRaces[0]),
            );
            const landedDist = this.getLandingDistance(this.validRaces[0]);
            this.camera.position.setLength(landedDist);
            this.targetCameraDist = landedDist;
            this.startAuto();
        } catch (error) {
            this.canvasHost.replaceChildren(
                GlobeDom.element(
                    "div",
                    "calendar-globe-fallback",
                    "3D globe unavailable. Check the Three.js connection.",
                ),
            );
            console.error("Unable to initialize the Formula 1 globe:", error);
        }
    }

    createRenderer() {
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(35, 1, 0.0001, 300);
        this.camera.position.set(0, 0, GLOBE_ZOOM_LANDED);
        this.scene.add(this.camera);

        this.renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: true,
        });
        this.maxAnisotropy = Math.min(
            this.renderer.capabilities.getMaxAnisotropy
                ? this.renderer.capabilities.getMaxAnisotropy()
                : 8,
            16,
        );
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

        const width = this.canvasHost.clientWidth || 700;
        const height = this.canvasHost.clientHeight || 520;
        this.renderer.setSize(width, height);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.canvasHost.appendChild(this.renderer.domElement);

        this.stars = new GlobeStarField();
        this.scene.add(this.stars.group);
    }

    createLights() {
        this.scene.add(new THREE.AmbientLight(0xffffff, 0.72));
        const viewLight = new THREE.DirectionalLight(0xffffff, 1.35);
        viewLight.position.set(-3.5, 2.6, 5);
        this.camera.add(viewLight);
    }

    async createEarth() {
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin("anonymous");

        const load = async (name) => {
            try {
                const texture = await loader.loadAsync(
                    GLOBE_TEXTURE_BASE + name,
                );
                texture.anisotropy = this.maxAnisotropy;
                return texture;
            } catch {
                return null;
            }
        };

        const [earthTexture, bumpTexture, specularTexture] = await Promise.all([
            load("earth_atmos_2048.jpg"),
            load("earth_normal_2048.jpg"),
            load("earth_specular_2048.jpg"),
        ]);

        this.earthGroup = new THREE.Group();
        this.scene.add(this.earthGroup);

        this.earthMesh = new THREE.Mesh(
            new THREE.SphereGeometry(GLOBE_EARTH_RADIUS, 256, 256),
            new THREE.MeshPhongMaterial({
                map: earthTexture,
                bumpMap: bumpTexture,
                bumpScale: 0.025,
                specularMap: specularTexture,
                shininess: 10,
                specular: new THREE.Color(0x334455),
            }),
        );
        this.earthGroup.add(this.earthMesh);

        this.atmoInner = new THREE.Mesh(
            new THREE.SphereGeometry(GLOBE_EARTH_RADIUS * 1.024, 128, 128),
            new THREE.MeshBasicMaterial({
                color: 0x4c9fff,
                transparent: true,
                opacity: 0.13,
                side: THREE.BackSide,
            }),
        );
        this.earthGroup.add(this.atmoInner);

        this.atmoOuter = new THREE.Mesh(
            new THREE.SphereGeometry(GLOBE_EARTH_RADIUS * 1.08, 128, 128),
            new THREE.MeshBasicMaterial({
                color: 0x2679d2,
                transparent: true,
                opacity: 0.055,
                side: THREE.BackSide,
            }),
        );
        this.earthGroup.add(this.atmoOuter);

        this.satPatchGroup = new THREE.Group();
        this.circuitGroup = new THREE.Group();
        this.earthGroup.add(this.satPatchGroup, this.circuitGroup);
    }

    createRaceData() {
        this.validRaces = this.races
            .map((race, index) => {
                const coords = race.circuitInfo || {};
                const fallback = GLOBE_FALLBACK_COORDINATES[race.slug];

                const lat =
                    coords.latitude != null &&
                    Number.isFinite(Number(coords.latitude))
                        ? Number(coords.latitude)
                        : fallback?.[0];
                const lon =
                    coords.longitude != null &&
                    Number.isFinite(Number(coords.longitude))
                        ? Number(coords.longitude)
                        : fallback?.[1];

                if (lat === undefined || lon === undefined) return null;

                return {
                    race,
                    index,
                    lat,
                    lon,
                    focusLat: lat,
                    focusLon: lon,
                    trackBounds: null,
                    trackLines: [],
                };
            })
            .filter(Boolean);

        if (!this.validRaces.length) {
            throw new Error("No circuit coordinates available");
        }

        const currentRace = this.calendar.findActiveOrNextRaceIndex(this.races);
        this.targetIndex = Math.max(
            0,
            this.validRaces.findIndex(
                (item) => item.race === this.races[currentRace],
            ),
        );
    }

    createRouteLayer() {
        this.validRaces.forEach((item, index) => {
            const point = GlobeMath.toVector(
                item.lat,
                item.lon,
                GLOBE_EARTH_RADIUS * 1.002,
            );

            const marker = new THREE.Mesh(
                new THREE.SphereGeometry(0.015, 24, 24),
                new THREE.MeshBasicMaterial({
                    color: GLOBE_TRACK_RED_HEX,
                    transparent: true,
                    opacity: 0.95,
                }),
            );
            marker.position.copy(point);
            this.circuitGroup.add(marker);

            const halo = new THREE.Mesh(
                new THREE.SphereGeometry(0.032, 24, 24),
                new THREE.MeshBasicMaterial({
                    color: GLOBE_TRACK_RED_HEX,
                    transparent: true,
                    opacity: 0.28,
                }),
            );
            halo.position.copy(point);
            halo.visible = false;
            this.circuitGroup.add(halo);

            this.markers.push({ marker, halo, point, item });

            if (index < this.validRaces.length - 1) {
                const next = this.validRaces[index + 1];
                const nextPoint = GlobeMath.toVector(
                    next.lat,
                    next.lon,
                    GLOBE_EARTH_RADIUS * 1.002,
                );
                const midpoint = point
                    .clone()
                    .add(nextPoint)
                    .normalize()
                    .multiplyScalar(1.72 + point.distanceTo(nextPoint) * 0.16);
                const curve = new THREE.QuadraticBezierCurve3(
                    point,
                    midpoint,
                    nextPoint,
                );
                const material = new THREE.MeshBasicMaterial({
                    color: 0xff3448,
                    transparent: true,
                    opacity: 0.35,
                });

                this.circuitGroup.add(
                    new THREE.Mesh(
                        new THREE.TubeGeometry(curve, 72, 0.002, 6, false),
                        material,
                    ),
                );
                this.routeArcs.push(material);
            }
        });

        this.flags = new GlobeFlagLayer(this.earthGroup, this.validRaces);
    }

    applyFreeRotation(dx, dy) {
        const dist = this.camera.position.length();
        const zoomRatio = GlobeMath.clamp(
            (dist - GLOBE_EARTH_RADIUS) / 1.5,
            0.04,
            1,
        );
        const speed = 0.0045 * zoomRatio;

        const yawQuat = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            dx * speed,
        );
        const pitchQuat = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(1, 0, 0),
            dy * speed,
        );

        this.earthGroup.quaternion
            .premultiply(yawQuat)
            .premultiply(pitchQuat)
            .normalize();
    }

    createFreeInput() {
        const dom = this.renderer.domElement;
        dom.style.touchAction = "none";
        dom.style.cursor = "grab";

        this.onPointerDown = (event) => {
            this.isDragging = true;
            this.dragLastX = event.clientX;
            this.dragLastY = event.clientY;
            this.dragVelX = 0;
            this.dragVelY = 0;
            this.transition = null;
            this.pendingActionAfterAlign = null;
            dom.style.cursor = "grabbing";
            dom.setPointerCapture?.(event.pointerId);
        };

        this.onPointerMove = (event) => {
            if (!this.isDragging) return;
            const dx = event.clientX - this.dragLastX;
            const dy = event.clientY - this.dragLastY;
            this.dragLastX = event.clientX;
            this.dragLastY = event.clientY;
            this.dragVelX = dx;
            this.dragVelY = dy;
            this.applyFreeRotation(dx, dy);
        };

        this.onPointerUp = (event) => {
            if (!this.isDragging) return;
            this.isDragging = false;
            dom.style.cursor = "grab";
            dom.releasePointerCapture?.(event.pointerId);
        };

        this.onWheel = (event) => {
            event.preventDefault();
            this.cameraTransition = null;
            const currentDist =
                this.targetCameraDist ?? this.camera.position.length();
            const minDist = GLOBE_EARTH_RADIUS + 0.0005;
            const maxDist = 14;
            const factor = 1 + GlobeMath.clamp(event.deltaY * 0.001, -0.3, 0.3);
            this.targetCameraDist = GlobeMath.clamp(
                currentDist * factor,
                minDist,
                maxDist,
            );
        };

        dom.addEventListener("pointerdown", this.onPointerDown);
        dom.addEventListener("pointermove", this.onPointerMove);
        dom.addEventListener("pointerup", this.onPointerUp);
        dom.addEventListener("pointercancel", this.onPointerUp);
        dom.addEventListener("wheel", this.onWheel, { passive: false });
    }

    setCircuitMapMode(enabled) {
        this.circuitMapMode = Boolean(enabled);
        if (this.ui.mapButton) {
            this.ui.mapButton.classList.toggle("active", this.circuitMapMode);
            this.ui.mapButton.textContent = this.circuitMapMode
                ? "GLOBE VIEW"
                : "CIRCUIT MAP";
        }
        if (this.section) {
            const hint = this.section.querySelector(".calendar-globe-hint");
            if (hint) {
                hint.textContent = this.circuitMapMode
                    ? "CIRCUIT MAP · FREE DRAG & ZOOM"
                    : "FREE DRAG TO ROTATE · SCROLL TO ZOOM";
            }
        }
    }

    bindControls() {
        this.ui.prevButton.addEventListener("click", () => {
            this.stopAuto();
            this.flyTo(this.active - 1, { force: true });
        });

        this.ui.nextButton.addEventListener("click", () => {
            this.stopAuto();
            this.flyTo(this.active + 1, { force: true });
        });

        this.ui.autoButton.addEventListener("click", () => {
            if (this.autoEnabled) this.stopAuto();
            else this.startAuto();
        });

        this.ui.mapButton.addEventListener("click", () => {
            const nextMapMode = !this.circuitMapMode;
            const current = this.validRaces[this.active];
            if (!current) return;

            this.setCircuitMapMode(false);
            this.alignToCircuit(
                current,
                () => {
                    this.setCircuitMapMode(nextMapMode);
                    const targetDist = nextMapMode
                        ? this.getLandingDistance(current)
                        : this.getCruiseDistance();
                    this.targetCameraDist = targetDist;
                    this.cameraTransition = {
                        start: this.camera.position.length(),
                        end: targetDist,
                        started: performance.now(),
                        duration: 1100,
                    };
                },
                {
                    duration: GLOBE_ALIGN_DURATION,
                    pullOutDistance: nextMapMode
                        ? undefined
                        : this.getCruiseDistance(),
                },
            );
        });
    }

    observeSize() {
        this.resizeObserver = new ResizeObserver(() => {
            const width = this.canvasHost.clientWidth;
            const height = this.canvasHost.clientHeight;
            if (!width || !height) return;

            this.camera.aspect = width / height;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(width, height);
        });
        this.resizeObserver.observe(this.canvasHost);
    }

    getCruiseDistance() {
        const halfVertical = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
        const halfHorizontal = Math.atan(
            Math.tan(halfVertical) * this.camera.aspect,
        );
        return (
            (GLOBE_EARTH_RADIUS * 1.25) /
            Math.sin(Math.min(halfVertical, halfHorizontal))
        );
    }

    getLandingDistance(item) {
    if (item?.trackBounds?.spanDeg) {
        const spanRad = (item.trackBounds.spanDeg * Math.PI) / 180;
        const physicalSpan = spanRad * GLOBE_EARTH_RADIUS;
        const halfFov = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
        const height = Math.max(
            0.0014,
            Math.min(0.0032, (physicalSpan * 1.05) / Math.tan(halfFov)),
        );
        return GLOBE_EARTH_RADIUS + height;
    }
    return GLOBE_ZOOM_LANDED;
}
    getFocusQuaternion(item) {
        const lat = item.focusLat ?? item.lat;
        const lon = item.focusLon ?? item.lon;
        const targetDir = GlobeMath.toVector(lat, lon, 1).normalize();
        const worldUp = new THREE.Vector3(0, 1, 0);

        const right = new THREE.Vector3().crossVectors(worldUp, targetDir);
        if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
        else right.normalize();

        const orthoUp = new THREE.Vector3()
            .crossVectors(targetDir, right)
            .normalize();
        const basis = new THREE.Matrix4().makeBasis(right, orthoUp, targetDir);
        return new THREE.Quaternion().setFromRotationMatrix(basis).invert();
    }

    isCenteredOnCircuit(item, maxAngleDeg = 3.0) {
        if (!item) return false;
        const focusDirWorld = GlobeMath.toVector(
            item.focusLat ?? item.lat,
            item.focusLon ?? item.lon,
            1,
        )
            .normalize()
            .applyQuaternion(this.earthGroup.quaternion)
            .normalize();
        const camDirWorld = this.camera.position.clone().normalize();
        const angleDeg = THREE.MathUtils.radToDeg(
            focusDirWorld.angleTo(camDirWorld),
        );
        return angleDeg <= maxAngleDeg;
    }

    alignToCircuit(item, onAligned, options = {}) {
        if (!item) {
            onAligned?.();
            return;
        }

        const targetQuat = this.getFocusQuaternion(item);
        const currentDist = this.camera.position.length();
        const pullOut = options.pullOutDistance ?? Math.max(currentDist, 2.2);

        if (this.isCenteredOnCircuit(item, 1.8) && !this.transition) {
            this.earthGroup.quaternion.copy(targetQuat);
            onAligned?.();
            return;
        }

        this.dragVelX = 0;
        this.dragVelY = 0;
        this.targetCameraDist = pullOut;

        const started = performance.now();
        this.transition = {
            start: this.earthGroup.quaternion.clone(),
            end: targetQuat,
            started,
            duration: options.duration ?? GLOBE_ALIGN_DURATION,
        };

        this.cameraTransition = {
            start: currentDist,
            end: pullOut,
            started,
            duration: options.duration ?? GLOBE_ALIGN_DURATION,
        };

        this.pendingActionAfterAlign = onAligned || null;
    }

    loadCircuitTracks() {
        return Promise.all(
            this.validRaces.map(async (item) => {
                const meta = this.calendar.findMatchingCircuitMeta(item);
                if (!meta) return;

                const geo = await this.calendar.fetchCircuitGeoJson(meta);
                const lines = this.calendar.extractGeoJsonLines(geo);
                if (!lines.length) return;

                const primaryLines =
                    GlobeSatelliteTiles.getPrimaryTrackRings(lines);
                item.trackLines = primaryLines;

                const bounds = this.calendar.computeLinesBounds(primaryLines);
                if (bounds) {
                    item.focusLat = bounds.centerLat;
                    item.focusLon = bounds.centerLon;
                    item.trackBounds = bounds;
                }
            }),
        );
    }

    buildPatchMesh(patchData, radiusScale, renderOrder) {
        const { minLon, maxLon, minLat, maxLat } = patchData.bounds;
        const segments = 56;
        const positions = [];
        const uvs = [];
        const indices = [];

        for (let iy = 0; iy <= segments; iy++) {
            const v = iy / segments;
            const lat = maxLat - v * (maxLat - minLat);
            for (let ix = 0; ix <= segments; ix++) {
                const u = ix / segments;
                const lon = minLon + u * (maxLon - minLon);
                const point = GlobeMath.toVector(
                    lat,
                    lon,
                    GLOBE_EARTH_RADIUS * radiusScale,
                );
                positions.push(point.x, point.y, point.z);
                uvs.push(u, 1 - v);
            }
        }

        for (let iy = 0; iy < segments; iy++) {
            for (let ix = 0; ix < segments; ix++) {
                const a = iy * (segments + 1) + ix;
                const b = a + 1;
                const c = a + (segments + 1);
                const d = c + 1;
                indices.push(a, c, b, b, c, d);
            }
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute(
            "position",
            new THREE.Float32BufferAttribute(positions, 3),
        );
        geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();

        const texture = new THREE.CanvasTexture(patchData.canvas);
        texture.anisotropy = this.maxAnisotropy;

        const mesh = new THREE.Mesh(
            geometry,
            new THREE.MeshBasicMaterial({
                map: texture,
                transparent: true,
                opacity: this.satPatchOpacity,
                depthWrite: false,
            }),
        );
        mesh.renderOrder = renderOrder;
        return mesh;
    }

    clearSatelliteMeshes() {
        this.satMeshes.forEach((mesh) => {
            this.satPatchGroup.remove(mesh);
            mesh.geometry.dispose();
            mesh.material.map?.dispose();
            mesh.material.dispose();
        });
        this.satMeshes = [];
    }

    async fetchPatchData(item) {
        if (!item) return null;
        const meta = this.calendar.findMatchingCircuitMeta(item);
        const lat = item.focusLat ?? meta?.lat ?? item.lat;
        const lon = item.focusLon ?? meta?.lon ?? item.lon;
        const grid = GlobeSatelliteTiles.chooseGrid(lat, item.trackBounds);
        const key = `${lat.toFixed(4)}_${lon.toFixed(4)}_${grid.zoom}_${grid.radius}_primary_only`;

        if (this.patchCache.has(key)) {
            return this.patchCache.get(key);
        }

        if (this.patchPending.has(key)) {
            return this.patchPending.get(key);
        }

        const promise = GlobeSatelliteTiles.build(
            lat,
            lon,
            grid.zoom,
            grid.radius,
            item.trackLines || [],
        ).then((data) => {
            this.patchPending.delete(key);
            if (data) {
                this.patchCache.set(key, data);
                if (this.patchCache.size > 6) {
                    this.patchCache.delete(this.patchCache.keys().next().value);
                }
            }
            return data;
        });

        this.patchPending.set(key, promise);
        return promise;
    }

    preloadNeighborPatches(index) {
        if (!this.validRaces.length) return;
        const nextIdx = (index + 1) % this.validRaces.length;
        const prevIdx =
            (index - 1 + this.validRaces.length) % this.validRaces.length;
        this.fetchPatchData(this.validRaces[nextIdx]);
        this.fetchPatchData(this.validRaces[prevIdx]);
    }

    async showSatellitePatch(item) {
        const requestId = ++this.patchRequestId;
        this.satPatchLoaded = false;

        const data = await this.fetchPatchData(item);

        if (requestId !== this.patchRequestId) return;

        this.clearSatelliteMeshes();

        if (data) {
            const mesh = this.buildPatchMesh(data, 1.0003, 8);
            this.satPatchGroup.add(mesh);
            this.satMeshes.push(mesh);
        }

        this.satPatchLoaded = true;
    }

    async updateInfo() {
        const item = this.validRaces[this.active];
        const { raceTitle, raceLocation, track, progress } = this.ui;

        raceTitle.textContent = item.race.grandPrix || "Grand Prix";
        raceLocation.textContent = [
            item.race.circuitLocation,
            item.race.country,
        ]
            .filter(Boolean)
            .join(", ");
        track.textContent =
            item.race.circuitOfficialName || "Formula 1 circuit";

        progress.replaceChildren();
        this.validRaces.forEach((entry, index) => {
            const dot = GlobeDom.button(
                `globe-dot${index === this.active ? " active" : ""}`,
                "",
                `Show ${entry.race.grandPrix || "race"}`,
            );
            dot.addEventListener("click", () => {
                this.stopAuto();
                this.flyTo(index, { force: true });
            });
            progress.appendChild(dot);
        });

        this.markers.forEach(({ marker, halo }, index) => {
            const selected = index === this.active;
            marker.scale.setScalar(selected ? 1.4 : 0.85);
            halo.visible = selected;
        });

        this.preloadNeighborPatches(this.active);
        await this.showSatellitePatch(item);
    }

    focusRace(item, duration, targetDistance) {
        const started = performance.now();
        this.targetCameraDist = targetDistance;

        this.transition = {
            start: this.earthGroup.quaternion.clone(),
            end: this.getFocusQuaternion(item),
            started,
            duration,
        };

        this.cameraTransition = {
            start: this.camera.position.length(),
            end: targetDistance,
            started,
            duration,
        };
    }

    beginTravelTo(to, nextIndex) {
        this.setCircuitMapMode(false);

        const from = this.validRaces[this.active] || to;
        const startPoint = GlobeMath.toVector(
            from.focusLat ?? from.lat,
            from.focusLon ?? from.lon,
            GLOBE_EARTH_RADIUS * 1.003,
        );
        const endPoint = GlobeMath.toVector(
            to.focusLat ?? to.lat,
            to.focusLon ?? to.lon,
            GLOBE_EARTH_RADIUS * 1.003,
        );
        const midpoint = startPoint
            .clone()
            .add(endPoint)
            .normalize()
            .multiplyScalar(1.68 + startPoint.distanceTo(endPoint) * 0.14);
        const curve = new THREE.QuadraticBezierCurve3(
            startPoint,
            midpoint,
            endPoint,
        );

        const material = new THREE.MeshBasicMaterial({
            color: GLOBE_TRACK_RED_HEX,
            transparent: true,
            opacity: 0.78,
        });
        const path = new THREE.Mesh(
            new THREE.TubeGeometry(curve, 100, 0.0024, 8, false),
            material,
        );
        this.earthGroup.add(path);
        this.travelPaths.push(material);

        this.active = nextIndex;
        this.updateInfo();

        this.travel = {
            started: performance.now(),
            duration: GLOBE_TRAVEL_DURATION,
            target: to,
            zoomedIn: false,
        };

        this.focusRace(to, GLOBE_TRAVEL_DURATION, this.getCruiseDistance());

        this.ui.flightStatus.textContent = `MOVING TO ${to.race.country || to.race.grandPrix || "CIRCUIT"}`;
    }

    flyTo(index, options = {}) {
        const nextIndex =
            (index + this.validRaces.length) % this.validRaces.length;
        const to = this.validRaces[nextIndex];
        const current = this.validRaces[this.active];

        if (
            nextIndex === this.active &&
            !this.travel &&
            this.isCenteredOnCircuit(to, 3.0) &&
            !options.force
        ) {
            return;
        }

        if (
            current &&
            !this.isCenteredOnCircuit(current, 4.0) &&
            !this.travel
        ) {
            this.setCircuitMapMode(false);
            this.ui.flightStatus.textContent = `ALIGNING TO ${current.race.country || current.race.grandPrix || "CIRCUIT"}...`;
            this.alignToCircuit(
                current,
                () => {
                    this.beginTravelTo(to, nextIndex);
                },
                {
                    duration: GLOBE_ALIGN_DURATION,
                    pullOutDistance: Math.max(
                        this.camera.position.length(),
                        2.2,
                    ),
                },
            );
            return;
        }

        this.beginTravelTo(to, nextIndex);
    }

    stopAuto() {
        this.autoEnabled = false;
        this.pendingActionAfterAlign = null;

        if (this.autoTimer) {
            clearTimeout(this.autoTimer);
            this.autoTimer = null;
        }

        this.ui.autoButton.classList.remove("active");
        this.ui.autoButton.textContent = "AUTO TOUR · OFF";
    }

    startAuto() {
        this.autoEnabled = true;
        this.ui.autoButton.classList.add("active");
        this.ui.autoButton.textContent = "AUTO TOUR · ON";

        const scheduleNext = () => {
            if (!this.autoEnabled) return;

            const current = this.validRaces[this.active];

            if (!this.isCenteredOnCircuit(current, 4.0)) {
                this.alignToCircuit(
                    current,
                    () => {
                        if (this.autoEnabled) scheduleNext();
                    },
                    {
                        duration: GLOBE_ALIGN_DURATION,
                        pullOutDistance: Math.max(
                            this.camera.position.length(),
                            2.2,
                        ),
                    },
                );
                return;
            }

            if (this.active >= this.targetIndex) {
                this.stopAuto();
                this.setCircuitMapMode(true);
                this.ui.flightStatus.textContent = "";
                const landDist = this.getLandingDistance(
                    this.validRaces[this.active],
                );
                this.targetCameraDist = landDist;
                this.cameraTransition = {
                    start: this.camera.position.length(),
                    end: landDist,
                    started: performance.now(),
                    duration: 1200,
                };
                return;
            }

            this.autoTimer = setTimeout(() => {
                this.flyTo(this.active + 1, { force: true });
                this.autoTimer = setTimeout(
                    scheduleNext,
                    GLOBE_TRAVEL_DURATION + 1400,
                );
            }, 2200);
        };

        if (
            this.active >= this.targetIndex &&
            this.isCenteredOnCircuit(this.validRaces[this.active], 4.0)
        ) {
            this.active = 0;
            this.updateInfo();
            this.earthGroup.quaternion.copy(
                this.getFocusQuaternion(this.validRaces[0]),
            );
        }

        scheduleNext();
    }

    updateCameraClip(camDist) {
        const near = GlobeMath.clamp(
            (camDist - GLOBE_EARTH_RADIUS) * 0.35,
            0.0001,
            1.5,
        );
        if (Math.abs(near - this.camera.near) > this.camera.near * 0.05) {
            this.camera.near = near;
            this.camera.updateProjectionMatrix();
        }
    }

    updateMarkers(zoomFactor) {
        this.markers.forEach(({ marker, halo }, index) => {
            const selected = index === this.active;
            marker.scale.setScalar((selected ? 1.35 : 0.85) * zoomFactor);
            marker.visible = zoomFactor > 0.04;
            marker.material.opacity = 0.95 * zoomFactor;
            halo.visible = selected && zoomFactor > 0.25;
        });

        this.routeArcs.forEach((material) => {
            material.opacity = 0.03 + 0.32 * zoomFactor;
        });

        this.travelPaths.forEach((material) => {
            material.opacity = 0.06 + 0.72 * zoomFactor;
        });
    }

    updateFlags(now, zoomFactor, farFactor) {
        const visibility = GlobeMath.smoothstep(0.3, 0.65, zoomFactor);
        this.flags.update(now, this.camera, visibility, 1 + 1.6 * farFactor);
    }

    updateFreeInertia(dt) {
        if (this.isDragging) return;
        if (Math.abs(this.dragVelX) > 0.02 || Math.abs(this.dragVelY) > 0.02) {
            this.applyFreeRotation(this.dragVelX, this.dragVelY);
            const damp = Math.exp(-dt * 0.008);
            this.dragVelX *= damp;
            this.dragVelY *= damp;
        }

        if (!this.cameraTransition && this.targetCameraDist != null) {
            const current = this.camera.position.length();
            const next = GlobeMath.lerp(
                current,
                this.targetCameraDist,
                1 - Math.exp(-dt * 0.01),
            );
            this.camera.position.setLength(next);
        }
    }

    updateTransitions(now) {
        let transitionFinished = false;

        if (this.transition) {
            const t = Math.min(
                (now - this.transition.started) / this.transition.duration,
                1,
            );
            this.earthGroup.quaternion.slerpQuaternions(
                this.transition.start,
                this.transition.end,
                GlobeMath.easeInOutSine(t),
            );
            if (t >= 1) {
                this.transition = null;
                transitionFinished = true;
            }
        }

        if (this.cameraTransition) {
            const t = Math.min(
                (now - this.cameraTransition.started) /
                    this.cameraTransition.duration,
                1,
            );
            const eased = GlobeMath.easeInOutSine(t);
            const dist = GlobeMath.lerp(
                this.cameraTransition.start,
                this.cameraTransition.end,
                eased,
            );
            this.camera.position.setLength(dist);
            this.targetCameraDist = dist;
            if (t >= 1) {
                this.cameraTransition = null;
                transitionFinished = true;
            }
        }

        if (
            transitionFinished &&
            !this.transition &&
            !this.cameraTransition &&
            this.pendingActionAfterAlign
        ) {
            const nextAction = this.pendingActionAfterAlign;
            this.pendingActionAfterAlign = null;
            nextAction();
        }
    }

    updateTravel(now) {
        if (!this.travel) return;

        const travel = this.travel;
        const t = Math.min((now - travel.started) / travel.duration, 1);

        if (
            t > 0.65 &&
            !travel.zoomedIn &&
            this.satPatchLoaded &&
            this.isCenteredOnCircuit(travel.target, 5.0)
        ) {
            travel.zoomedIn = true;
            const landDist = this.getLandingDistance(travel.target);
            this.targetCameraDist = landDist;
            this.cameraTransition = {
                start: this.camera.position.length(),
                end: landDist,
                started: now,
                duration: Math.max(950, (1 - t) * travel.duration),
            };
            this.ui.flightStatus.textContent = `ZOOMING ON ${travel.target.race.country || travel.target.race.grandPrix || "CIRCUIT"}`;
        }

        if (t >= 1) {
            if (!this.satPatchLoaded) {
                this.ui.flightStatus.textContent = "LOADING SATELLITE MAP...";
                return;
            }

            const arrived = travel.target;
            this.travel = null;
            this.earthGroup.quaternion.copy(this.getFocusQuaternion(arrived));
            const landDist = this.getLandingDistance(arrived);
            this.camera.position.setLength(landDist);
            this.targetCameraDist = landDist;
            this.setCircuitMapMode(true);
            this.ui.flightStatus.textContent = "";
        }
    }

    updateSatelliteBlend(dt, zoomFactor) {
        const blend = 1 - GlobeMath.smoothstep(0.06, 0.78, zoomFactor);
        const targetOpacity = this.satPatchLoaded ? blend : 0;
        this.satPatchOpacity +=
            (targetOpacity - this.satPatchOpacity) *
            (1 - Math.exp(-dt * 0.006));

        this.satMeshes.forEach((mesh) => {
            mesh.material.opacity = this.satPatchOpacity;
            mesh.visible = this.satPatchOpacity > 0.005;
        });
    }

    dispose() {
        this.resizeObserver?.disconnect();
        const dom = this.renderer?.domElement;
        if (dom) {
            dom.removeEventListener("pointerdown", this.onPointerDown);
            dom.removeEventListener("pointermove", this.onPointerMove);
            dom.removeEventListener("pointerup", this.onPointerUp);
            dom.removeEventListener("pointercancel", this.onPointerUp);
            dom.removeEventListener("wheel", this.onWheel);
        }
        this.renderer?.dispose();
        if (this.autoTimer) clearTimeout(this.autoTimer);
    }

    animate() {
        if (!this.canvasHost.isConnected) {
            this.dispose();
            return;
        }

        requestAnimationFrame(this.animate);

        const now = performance.now();
        const dt = Math.min(now - this.lastFrame, 100);
        this.lastFrame = now;

        const camDist = this.camera.position.length();
        const cruise = this.getCruiseDistance();
        const zoomFactor = GlobeMath.clamp((camDist - 1.552) / 0.85, 0, 1);
        const farFactor = GlobeMath.clamp(
            (camDist - 2.4) / Math.max(0.5, cruise - 2.4),
            0,
            1,
        );

        this.updateCameraClip(camDist);
        this.updateMarkers(zoomFactor);
        this.updateFlags(now, zoomFactor, farFactor);
        this.updateFreeInertia(dt);
        this.updateTransitions(now);
        this.updateTravel(now);
        this.updateSatelliteBlend(dt, zoomFactor);

        this.stars.update(now);
        this.renderer.render(this.scene, this.camera);
    }
}
