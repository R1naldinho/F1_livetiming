class StandingsUI {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.data = null;
        this.currentView = "standings";
        this.standingsMode = "drivers";
        this.driverSubMode = "total";
        this.constructorSubMode = "total";
        this.driverPointChartMode = "cumulative";
        this.teamPointChartMode = "cumulative";
        this.compareDriverChartMode = "cumulative";
        this.compareTeamChartMode = "cumulative";
        this.formSpan = 5;

        this.selectedDriverIndex = 0;
        this.selectedTeamName = null;
        this.selectedCompare1Index = 0;
        this.selectedCompare2Index = 1;
        this.selectedCompareTeam1Index = 0;
        this.selectedCompareTeam2Index = 1;

        this.charts = [];
        this.isLight = document.body.classList.contains("light-mode");
        this.updateThemeVariables();
        this.initLayout();
        this.initializeData();

        const observer = new MutationObserver(() => {
            const currentLight = document.body.classList.contains("light-mode");
            if (this.isLight !== currentLight) {
                this.isLight = currentLight;
                this.updateThemeVariables();
                this.render();
            }
        });
        observer.observe(document.body, {
            attributes: true,
            attributeFilter: ["class"],
        });
    }

    async loadZoomPlugin() {
        if (typeof Chart === "undefined") return;

        const zoomPlugin = window.ChartZoom || window["chartjs-plugin-zoom"];

        if (zoomPlugin) {
            try {
                Chart.register(zoomPlugin);
            } catch (e) {}
        }
    }

    loadScript(src) {
        return new Promise((resolve, reject) => {
            const existing = document.querySelector(`script[src="${src}"]`);
            if (existing) {
                existing.addEventListener("load", resolve, { once: true });
                existing.addEventListener("error", reject, { once: true });
                return;
            }
            const script = document.createElement("script");
            script.src = src;
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
    }

    updateThemeVariables() {
        this.textColor = this.isLight ? "#111827" : "#f0f6fc";
        this.gridColor = this.isLight ? "#e5e7eb" : "#30363d";
        this.cardBg = this.isLight ? "#ffffff" : "#161b22";
    }

    el(tag, props = {}, ...children) {
        const element = document.createElement(tag);
        for (const k in props) {
            if (k === "style" && typeof props[k] === "object") {
                Object.assign(element.style, props[k]);
            } else if (k === "className") {
                element.className = props[k];
            } else if (k === "textContent") {
                element.textContent = props[k];
            } else if (k.startsWith("on") && typeof props[k] === "function") {
                element.addEventListener(
                    k.substring(2).toLowerCase(),
                    props[k],
                );
            } else {
                element.setAttribute(k, props[k]);
            }
        }
        children.flat().forEach((child) => {
            if (child != null) {
                element.appendChild(
                    typeof child === "object" && child.nodeType
                        ? child
                        : document.createTextNode(child),
                );
            }
        });
        return element;
    }

    initLayout() {
        while (this.container.firstChild)
            this.container.removeChild(this.container.firstChild);

        const nav = this.el(
            "div",
            { className: "standings-main-nav" },
            this.createNavBtn("Standings", "standings"),
            this.createNavBtn("Drivers", "driver-dash"),
            this.createNavBtn("Teams", "team-dash"),
            this.createNavBtn("Form", "form-status"),
            this.createNavBtn("Compare Drivers", "compare-drivers"),
            this.createNavBtn("Compare Teams", "compare-teams"),
        );

        this.contentWrapper = this.el("div", {
            className: "standings-content-wrapper",
        });
        this.container.appendChild(nav);
        this.container.appendChild(this.contentWrapper);
    }

    createNavBtn(text, viewName) {
        return this.el("button", {
            className: `standings-nav-btn ${this.currentView === viewName ? "active" : ""}`,
            textContent: text,
            onClick: (e) => {
                document
                    .querySelectorAll(".standings-main-nav .standings-nav-btn")
                    .forEach((b) => b.classList.remove("active"));
                e.target.classList.add("active");
                this.currentView = viewName;
                this.render();
            },
        });
    }

    async initializeData() {
        while (this.contentWrapper.firstChild)
            this.contentWrapper.removeChild(this.contentWrapper.firstChild);
        this.contentWrapper.appendChild(
            this.el("div", { textContent: "Loading standings data..." }),
        );

        try {
            await this.loadZoomPlugin().catch(() => {});
            const [calendarResult, standingsResult] = await Promise.all([
                this.loadCalendarData(),
                this.loadStandingsData(),
            ]);
            if (!calendarResult || !standingsResult)
                throw new Error("Unable to load required data");
            this.render();
        } catch (err) {
            console.error("Unable to initialize standings:", err);
            while (this.contentWrapper.firstChild)
                this.contentWrapper.removeChild(this.contentWrapper.firstChild);
            this.contentWrapper.appendChild(
                this.el("div", { textContent: "Unable to load standings." }),
            );
        }
    }

    async loadStandingsData() {
        const res = await fetch("/api/standings");
        if (!res.ok) throw new Error("Failed to load standings");
        this.data = await res.json();
        if (
            this.data.constructors &&
            this.data.constructors.length &&
            !this.selectedTeamName
        ) {
            this.selectedTeamName = this.data.constructors[0].teamName;
        }
        return this.data;
    }

    async fetchStandings() {
        return this.initializeData();
    }

    getAllGrandsPrix() {
        const gps = [];
        if (!this.data || !this.data.drivers) return gps;
        this.data.drivers.forEach((d) => {
            if (d.raceResults) {
                d.raceResults.forEach((r) => {
                    if (!gps.includes(r.grandPrix)) gps.push(r.grandPrix);
                });
            }
        });
        return gps;
    }

    getSeasonYear() {
        return parseInt(
            this.data?.year ||
                localStorage.getItem("selected_year") ||
                new Date().getFullYear(),
            10,
        );
    }

    normalizeGrandPrixName(name) {
        return String(name || "")
            .toLowerCase()
            .replace(/[’']/g, "'")
            .replace(/[-–—]/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    async loadCalendarData() {
        if (this.calendarData) return this.calendarData;

        try {
            const response = await fetch("/api/calendar");
            if (!response.ok) {
                throw new Error(`Error: ${response.status}`);
            }
            const data = await response.json();

            if (Array.isArray(data)) {
                this.calendarData = this.parseCalendarResponse(data);
            } else {
                this.calendarData = data;
            }
        } catch (error) {
            console.error("Impossible loading calendar:", error);
            this.calendarData = {};
        }

        return this.calendarData;
    }

    parseCalendarResponse(racesList) {
        const configs = {};

        racesList.forEach((race) => {
            const year = race.year || this.getSeasonYear();
            if (!configs[year]) {
                configs[year] = { races: 0, sprints: [] };
            }

            configs[year].races += 1;

            if (race.isSprint || race.type === "sprint" || race.hasSprint) {
                configs[year].sprints.push(
                    race.raceName || race.grandPrix || race.name,
                );
            }
        });

        return configs;
    }

    async getSeasonConfig() {
        const calendarData = await this.loadCalendarData();
        return this.buildSeasonConfig(calendarData);
    }

    buildSeasonConfig(calendarData) {
        const season = Array.isArray(calendarData)
            ? calendarData
            : calendarData?.races ||
              calendarData?.calendar ||
              calendarData?.data ||
              [];
        const races = season.filter((race) => !race.isTesting);
        const sprints = races.filter(
            (race) =>
                race.sessions &&
                race.sessions.some((s) => s.name?.toLowerCase() === "sprint"),
        );
        const sprintCount = sprints.length;
        const raceCount = races.length;
        const remainingRaces = races.filter((race) => {
            const raceSession = race.sessions?.find(
                (s) => s.session === "r" || s.sessionType === "Race",
            );
            return raceSession && raceSession.state !== "completed";
        });
        const remainingSprints = sprints.filter((race) => {
            const sprintSession = race.sessions?.find(
                (s) => s.session === "s" || s.name?.toLowerCase() === "sprint",
            );
            return sprintSession && sprintSession.state !== "completed";
        });
        return {
            ...(this.baseConfig || {}),
            races,
            sprints,
            sprintCount,
            maxDriverPointsTotal: raceCount * 25 + sprintCount * 8,
            maxConstructorPointsTotal: raceCount * 43 + sprintCount * 15,
            maxDriverPointsRemaining:
                remainingRaces.length * 25 + remainingSprints.length * 8,
            maxConstructorPointsRemaining:
                remainingRaces.length * 43 + remainingSprints.length * 15,
            remainingRaces: remainingRaces,
            remainingSprints: remainingSprints,
        };
    }

    getSeasonConfigSync() {
        return this.buildSeasonConfig(this.calendarData || {});
    }

    isSprintGrandPrix(gp) {
        const config = this.getSeasonConfigSync();
        const name = this.normalizeGrandPrixName(gp);
        const sprints = Array.isArray(config?.sprints) ? config.sprints : [];
        return sprints.some((s) => {
            const sprint = this.normalizeGrandPrixName(
                typeof s === "string" ? s : s.raceName || s.grandPrix || s.name,
            );
            return (
                name === sprint ||
                name.includes(sprint.replace(" grand prix", "")) ||
                sprint.includes(name.replace(" grand prix", ""))
            );
        });
    }

    getChampionshipInfo() {
        const config = this.getSeasonConfigSync();

        const totalRaces = Array.isArray(config?.races)
            ? config.races.length
            : config?.races || 0;
        const totalSprints = Array.isArray(config?.sprints)
            ? config.sprints.length
            : config?.sprints || 0;

        const completedRaces = config.completedRaces;
        const completedSprints = config.completedSprints;

        const remainingRaces = Math.max(0, totalRaces - completedRaces);
        const remainingSprints = Math.max(0, totalSprints - completedSprints);

        const completedDriverMax =
            config.maxDriverPointsTotal - config.maxDriverPointsRemaining;
        const completedConstructorMax =
            config.maxConstructorPointsTotal -
            config.maxConstructorPointsRemaining;
        const remainingDriverMax = config.maxDriverPointsRemaining;
        const remainingConstructorMax = config.maxConstructorPointsRemaining;

        const leaderDriverPoints = this.data?.drivers?.length
            ? Math.max(...this.data.drivers.map((d) => parseFloat(d.pts) || 0))
            : 0;

        const leaderConstructorPoints = this.data?.constructors?.length
            ? Math.max(
                  ...this.data.constructors.map((c) => parseFloat(c.pts) || 0),
              )
            : 0;

        const driverAlive =
            this.data?.drivers?.map((d) => {
                const points = parseFloat(d.pts) || 0;
                return {
                    item: d,
                    points,
                    maxRemaining: remainingDriverMax,
                    canWin: points + remainingDriverMax >= leaderDriverPoints,
                };
            }) || [];

        const constructorAlive =
            this.data?.constructors?.map((c) => {
                const points = parseFloat(c.pts) || 0;
                return {
                    item: c,
                    points,
                    maxRemaining: remainingConstructorMax,
                    canWin:
                        points + remainingConstructorMax >=
                        leaderConstructorPoints,
                };
            }) || [];

        return {
            config,
            completedRaces,
            completedSprints,
            remainingRaces,
            remainingSprints,
            completedDriverMax,
            completedConstructorMax,
            remainingDriverMax,
            remainingConstructorMax,
            leaderDriverPoints,
            leaderConstructorPoints,
            driverAlive,
            constructorAlive,
            soleDriver: driverAlive.filter((x) => x.canWin).length === 1,
            soleConstructor:
                constructorAlive.filter((x) => x.canWin).length === 1,
        };
    }

    getDriverChampionshipStatus(driver) {
        const info = this.getChampionshipInfo();
        const entry = info.driverAlive.find((x) => x.item === driver);
        if (!entry) return "";
        if (!entry.canWin) return "eliminated";
        if (info.soleDriver && entry.points === info.leaderDriverPoints)
            return "champion";
        return "alive";
    }

    getConstructorChampionshipStatus(constructor) {
        const info = this.getChampionshipInfo();
        const entry = info.constructorAlive.find((x) => x.item === constructor);
        if (!entry) return "";
        if (!entry.canWin) return "eliminated";
        if (
            info.soleConstructor &&
            entry.points === info.leaderConstructorPoints
        )
            return "champion";
        return "alive";
    }

    getChampionshipRowClass(status) {
        return status === "champion" ? "championship-clinched" : "";
    }

    createChampionshipStatus(status) {
        if (status !== "champion") return null;

        const container = this.el("span", {
            className: "championship-status champion",
        });

        const svgSource = `
            <svg
            xmlns:dc="http://purl.org/dc/elements/1.1/"
            xmlns:cc="http://creativecommons.org/ns#"
            xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
            xmlns:svg="http://www.w3.org/2000/svg"
            xmlns="http://www.w3.org/2000/svg"
            xmlns:xlink="http://www.w3.org/1999/xlink"
            xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
            xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
            version="1.0"
            width="58"
            height="53"
            id="svg36"
            sodipodi:docname="lorbeer-kranz-leer.svg"
            inkscape:version="0.92.2 (5c3e80d, 2017-08-06)">
            <metadata
                id="metadata42">
                <rdf:RDF>
                <cc:Work
                    rdf:about="">
                    <dc:format>image/svg+xml</dc:format>
                    <dc:type
                    rdf:resource="http://purl.org/dc/dcmitype/StillImage" />
                    <dc:title></dc:title>
                </cc:Work>
                </rdf:RDF>
            </metadata>
            <defs
                id="defs40">
                <linearGradient
                inkscape:collect="always"
                id="linearGradient4717">
                <stop
                    style="stop-color:#ffd95a;stop-opacity:0.65"
                    offset="0"
                    id="stop4713" />
                <stop
                    style="stop-color:#e6a700;stop-opacity:1"
                    offset="1"
                    id="stop4715" />
                </linearGradient>
                <radialGradient
                inkscape:collect="always"
                xlink:href="#linearGradient4717"
                id="radialGradient4719"
                cx="223.95508"
                cy="125.48293"
                fx="223.95508"
                fy="125.48293"
                r="158.36023"
                gradientTransform="matrix(0.99992473,0.01226901,-0.01564104,1.2747452,1.9795409,-37.223546)"
                gradientUnits="userSpaceOnUse" />
                <linearGradient
                gradientTransform="matrix(0.22116326,0,0,0.22116326,48.742492,-29.402522)"
                id="SVGID_82_"
                gradientUnits="userSpaceOnUse"
                x1="1386.7239"
                y1="1403.7546"
                x2="1901.9294"
                y2="1403.7546">
                <stop
                    offset="0"
                    style="stop-color:#FFE964"
                    id="stop2661" />
                <stop
                    offset="0.0123"
                    style="stop-color:#F6DA5C"
                    id="stop2663" />
                <stop
                    offset="0.0525"
                    style="stop-color:#DCAE43"
                    id="stop2665" />
                <stop
                    offset="0.0886"
                    style="stop-color:#CA8E31"
                    id="stop2667" />
                <stop
                    offset="0.1188"
                    style="stop-color:#BE7A26"
                    id="stop2669" />
                <stop
                    offset="0.1394"
                    style="stop-color:#BA7322"
                    id="stop2671" />
                <stop
                    offset="0.1711"
                    style="stop-color:#AA6118"
                    id="stop2673" />
                <stop
                    offset="0.2182"
                    style="stop-color:#8B3E04"
                    id="stop2675" />
                <stop
                    offset="0.2412"
                    style="stop-color:#A05B17"
                    id="stop2677" />
                <stop
                    offset="0.2998"
                    style="stop-color:#D3A045"
                    id="stop2679" />
                <stop
                    offset="0.3421"
                    style="stop-color:#F3CB62"
                    id="stop2681" />
                <stop
                    offset="0.3636"
                    style="stop-color:#FFDC6D"
                    id="stop2683" />
                <stop
                    offset="0.4545"
                    style="stop-color:#FFFFB5"
                    id="stop2685" />
                <stop
                    offset="0.5576"
                    style="stop-color:#FCFDF6"
                    id="stop2687" />
                <stop
                    offset="0.6545"
                    style="stop-color:#FFFF9C"
                    id="stop2689" />
                <stop
                    offset="0.7758"
                    style="stop-color:#FDDC53"
                    id="stop2691" />
                <stop
                    offset="0.7981"
                    style="stop-color:#F5CF4A"
                    id="stop2693" />
                <stop
                    offset="0.8393"
                    style="stop-color:#E1AD31"
                    id="stop2695" />
                <stop
                    offset="0.8944"
                    style="stop-color:#C0770A"
                    id="stop2697" />
                <stop
                    offset="0.903"
                    style="stop-color:#BB6E03"
                    id="stop2699" />
                <stop
                    offset="1"
                    style="stop-color:#5B1F03"
                    id="stop2701" />
                </linearGradient>
                <linearGradient
                gradientTransform="matrix(0.22116326,0,0,0.22116326,48.742492,-29.402522)"
                id="SVGID_81_"
                gradientUnits="userSpaceOnUse"
                x1="1386.7239"
                y1="1403.7546"
                x2="1901.9294"
                y2="1403.7546">
                <stop
                    offset="0"
                    style="stop-color:#2E1300"
                    id="stop2642" />
                <stop
                    offset="0.1265"
                    style="stop-color:#734200"
                    id="stop2644" />
                <stop
                    offset="0.3198"
                    style="stop-color:#D0C459"
                    id="stop2646" />
                <stop
                    offset="0.4146"
                    style="stop-color:#FFFF8A"
                    id="stop2648" />
                <stop
                    offset="0.6111"
                    style="stop-color:#FFEB5C"
                    id="stop2650" />
                <stop
                    offset="0.8827"
                    style="stop-color:#A67C21"
                    id="stop2652" />
                <stop
                    offset="1"
                    style="stop-color:#5C2C00"
                    id="stop2654" />
                <stop
                    offset="1"
                    style="stop-color:#725316"
                    id="stop2656" />
                </linearGradient>
                <linearGradient
                id="linearGradient4195">
                <stop
                    offset="0"
                    stop-color="#f3ed6d"
                    id="stop4197" />
                <stop
                    offset=".071429"
                    stop-color="#ede77c"
                    id="stop4199" />
                <stop
                    offset=".14286"
                    stop-color="#f5ef72"
                    id="stop4201" />
                <stop
                    offset=".21429"
                    stop-color="#f4e65c"
                    id="stop4203" />
                <stop
                    offset=".28571"
                    stop-color="#eed756"
                    id="stop4205" />
                <stop
                    offset=".35714"
                    stop-color="#e9c952"
                    id="stop4207" />
                <stop
                    offset=".42857"
                    stop-color="#eac74d"
                    id="stop4209" />
                <stop
                    offset=".5"
                    stop-color="#eac848"
                    id="stop4211" />
                <stop
                    offset=".57143"
                    stop-color="#e6c842"
                    id="stop4213" />
                <stop
                    offset=".64286"
                    stop-color="#e1c540"
                    id="stop4215" />
                <stop
                    offset=".71429"
                    stop-color="#dbbd3c"
                    id="stop4217" />
                <stop
                    offset=".78571"
                    stop-color="#d1ae39"
                    id="stop4219" />
                <stop
                    offset=".85714"
                    stop-color="#c7a534"
                    id="stop4221" />
                <stop
                    offset=".92857"
                    stop-color="#c4a92f"
                    id="stop4223" />
                <stop
                    offset="1"
                    stop-color="#c1ac2d"
                    id="stop4225" />
                </linearGradient>
                <filter
                style="color-interpolation-filters:sRGB"
                inkscape:label="Emboss Shader"
                inkscape:menu-tooltip="Combination of satiny and emboss effect"
                inkscape:menu="Non realistic 3D shaders"
                height="1.5"
                y="-0.25"
                width="1.5"
                x="-0.25"
                id="filter8631-6">
                <feGaussianBlur
                    result="result8"
                    stdDeviation="5"
                    in="SourceGraphic"
                    id="feGaussianBlur8633-0" />
                <feComposite
                    result="result19"
                    operator="xor"
                    in2="result8"
                    id="feComposite8635-6" />
                <feComposite
                    in2="result8"
                    result="result17"
                    operator="arithmetic"
                    k2="1"
                    id="feComposite8637-2"
                    k1="0"
                    k3="0"
                    k4="0" />
                <feOffset
                    in="result8"
                    result="result18"
                    id="feOffset8639-6" />
                <feDisplacementMap
                    result="result4"
                    scale="100"
                    yChannelSelector="A"
                    xChannelSelector="A"
                    in="result18"
                    in2="result17"
                    id="feDisplacementMap8641-1" />
                <feComposite
                    k3="0.5"
                    k1="0.5"
                    in="result4"
                    operator="arithmetic"
                    result="result2"
                    in2="result4"
                    id="feComposite8643-8"
                    k2="0"
                    k4="0" />
                <feComposite
                    operator="over"
                    in="result2"
                    result="fbSourceGraphic"
                    in2="result2"
                    id="feComposite8645-7" />
                <feComposite
                    result="result15"
                    operator="in"
                    in2="fbSourceGraphic"
                    id="feComposite8647-9" />
                <feComposite
                    in="result15"
                    operator="in"
                    in2="result8"
                    result="result16"
                    id="feComposite8649-2" />
                </filter>
                <filter
                inkscape:collect="always"
                style="color-interpolation-filters:sRGB"
                id="filter5070"
                x="-0.012615586"
                width="1.0252312"
                y="-0.013841189"
                height="1.0276824">
                <feGaussianBlur
                    inkscape:collect="always"
                    stdDeviation="1.6599064"
                    id="feGaussianBlur5072" />
                </filter>
            </defs>
            <sodipodi:namedview
                pagecolor="#ffffff"
                bordercolor="#666666"
                borderopacity="1"
                objecttolerance="10"
                gridtolerance="10"
                guidetolerance="10"
                inkscape:pageopacity="0"
                inkscape:pageshadow="2"
                inkscape:window-width="1380"
                inkscape:window-height="953"
                id="namedview38"
                showgrid="false"
                inkscape:zoom="2.3665609"
                inkscape:cx="161.8748"
                inkscape:cy="148.58506"
                inkscape:window-x="1053"
                inkscape:window-y="212"
                inkscape:window-maximized="0"
                inkscape:current-layer="svg36"
                inkscape:snap-global="false"
                showguides="true" />
            <g
                id="g5076"
                transform="translate(-64.080293,20.557994)">
                <path
                inkscape:connector-curvature="0"
                style="opacity:0.50400002;fill:#000000;fill-opacity:1;stroke:#000000;stroke-width:0.93904436;stroke-opacity:1;filter:url(#filter5070)"
                d="m 143.69922,-16.574219 c -11.04494,4.854973 -23.40097,9.4683311 -30.06445,22.6386721 -4.68287,7.1205619 -4.80387,16.3913319 -8.10547,24.1464849 6.1158,-6.501993 15.58349,-13.160155 20.97851,-20.7246099 6.01849,-9.4997444 9.07864,-18.0112601 17.19141,-26.0605471 z m 164.51172,0 c 8.11277,8.049287 11.17487,16.5608027 17.19336,26.0605471 5.39502,7.5644549 14.86076,14.2226169 20.97656,20.7246099 -3.3016,-7.755152 -3.4226,-17.025923 -8.10547,-24.1464849 -6.66348,-13.170341 -19.01951,-17.7836991 -30.06445,-22.6386721 z M 113.91016,0.390625 c -5.62925,1.6211189 -10.63239,5.4766012 -14.578129,11.03125 -9.091887,10.794409 -10.650938,24.955987 -6.882812,42.029297 1.29642,4.515656 -0.546937,8.745577 -0.285157,12.960937 2.670395,-6.196346 5.695046,-11.891942 11.576168,-15.880859 13.11411,-8.396211 16.72071,-12.842155 20.07618,-20.757812 3.94553,-9.307642 4.67865,-10.690112 4.76562,-19.042969 -3.8045,12.0144 -15.28958,17.056464 -23.05273,25.167969 -3.98965,4.42761 -7.185187,9.557822 -9.003909,14.990234 l -0.279297,-0.25 c 0.955858,-4.806688 2.87563,-9.125741 3.980466,-13.814453 3.46522,-12.678655 2.75319,-27.9402133 13.6836,-36.433594 z m 223.7207,0 c 10.93041,8.4933807 10.21837,23.754939 13.68359,36.433594 1.10484,4.688712 3.02461,9.007765 3.98047,13.814453 l -0.2793,0.25 c -1.81872,-5.432412 -5.01426,-10.562624 -9.0039,-14.990234 -7.76315,-8.111504 -19.24824,-13.153569 -23.05274,-25.167969 0.087,8.352857 0.82205,9.735327 4.76758,19.042969 3.35547,7.915658 6.96011,12.361601 20.07422,20.757812 5.88113,3.988917 8.90578,9.684513 11.57617,15.880859 0.26178,-4.21536 -1.58157,-8.445281 -0.28515,-12.960937 3.76813,-17.07331 2.20907,-31.234888 -6.88282,-42.029297 -3.94574,-5.5546488 -8.94887,-9.4101311 -14.57812,-11.03125 z M 90.582031,23.103516 c -0.285043,-0.06111 -0.440803,0.189404 -0.662109,0.314453 -7.621928,10.996064 -14.276223,19.314775 -13.947266,34.09375 -1.026473,18.187407 10.514507,34.765271 11.671875,51.917971 1.750611,-13.130771 10.807487,-22.406215 18.300779,-32.583987 -0.98775,4.349179 -2.13436,8.562369 -4.11523,12.345703 -8.209221,14.068624 -16.380098,30.769014 -10.720705,48.769534 -0.130895,0.19017 -0.315508,0.44085 -0.527344,0.31054 -2.27427,-5.94788 -2.663387,-12.7527 -4.253906,-19.08984 C 82.527063,102.23951 70.939767,88.139797 74.300781,68.609375 72.526838,72.847055 71.808642,77.6298 70.869141,82.25 c -1.983204,11.940394 -3.039316,19.30572 -0.126953,30.27344 3.53927,13.75705 18.448306,28.93333 24.466796,41.53125 l 0.822266,0.74609 c -0.876637,-6.83476 -1.323965,-14.19285 0.382812,-20.71094 2.59375,-10.43136 9.722618,-20.62507 11.718748,-31.37695 1.04045,-8.431763 -1.27928,-17.779819 -2.15625,-25.910156 2.70485,-3.676944 5.2104,-7.469552 7.08399,-11.609375 2.47318,-6.247039 1.43629,-15.135756 2.17773,-21.894531 -0.99633,2.877898 -2.71112,5.366165 -4.65039,7.816406 -9.08155,9.36475 -19.478768,18.977574 -21.455078,32.550782 -0.331541,1.92903 -0.437578,3.9336 -0.933593,5.808593 -0.389229,0.193565 -0.390205,-0.311196 -0.554688,-0.433593 l 1.107422,-16.830078 c 0.382341,-16.439189 -6.55998,-34.665617 1.830078,-49.107422 z m 270.746089,0 c 8.39005,14.441805 1.44969,32.668233 1.83204,49.107422 l 1.10546,16.830078 c -0.16448,0.122397 -0.1635,0.627158 -0.55273,0.433593 -0.49601,-1.874993 -0.60401,-3.879563 -0.93555,-5.808593 -1.9763,-13.573208 -12.37352,-23.186032 -21.45507,-32.550782 -1.93927,-2.450241 -3.65406,-4.938508 -4.65039,-7.816406 0.74144,6.758775 -0.2935,15.647492 2.17968,21.894531 1.87359,4.139823 4.37719,7.932431 7.08203,11.609375 -0.87697,8.130337 -3.19474,17.478394 -2.15429,25.910156 1.99613,10.75188 9.125,20.94559 11.71875,31.37695 1.70678,6.51809 1.25749,13.87618 0.38086,20.71094 l 0.82226,-0.74609 c 6.01849,-12.59792 20.92948,-27.7742 24.46875,-41.53125 2.91236,-10.96772 1.85431,-18.333046 -0.1289,-30.27344 -0.9395,-4.6202 -1.6577,-9.402945 -3.43164,-13.640625 3.36101,19.530422 -8.22629,33.630135 -12.02735,50.572265 -1.59052,6.33714 -1.97962,13.14196 -4.25391,19.08984 -0.21183,0.13031 -0.39645,-0.12037 -0.52734,-0.31054 5.65939,-18.00052 -2.50953,-34.70091 -10.71875,-48.769534 -1.98087,-3.783334 -3.12944,-7.996524 -4.11719,-12.345703 7.4933,10.177772 16.55019,19.453217 18.30078,32.583987 1.15738,-17.152701 12.69836,-33.730564 11.67188,-51.917971 0.32896,-14.778975 -6.32338,-23.097686 -13.94531,-34.09375 -0.2213,-0.125049 -0.37903,-0.375561 -0.66407,-0.314453 z M 104.84375,115.50781 c 1.38902,13.9572 -3.95749,25.7937 -3.58203,39.80078 0.37545,8.46117 2.81034,15.95994 6.72851,22.70899 l -0.66406,0.002 c -5.29341,-7.87325 -9.426875,-16.2506 -15.613279,-23.74805 -9.602539,-10.48187 -21.854528,-21.22907 -23.115235,-35.79882 -1.630562,12.16681 0.562984,23.57309 5.390625,33.65625 4.82764,10.08317 12.289201,18.84243 21.19336,25.71093 l 4.148437,2.9043 c 7.340332,5.43365 13.122202,7.56579 20.175782,13.74609 v -0.75976 c -5.40191,-10.17041 -4.7081,-22.25194 -5.57031,-34.58985 -0.86221,-12.33788 -3.28109,-24.93288 -6.60938,-36.13085 z m 242.22266,0 -2.48243,7.50196 c -3.32829,11.19797 -5.74521,23.79297 -6.60742,36.13085 -0.86221,12.3379 -0.1684,24.41944 -5.57031,34.58985 v 0.75976 c 7.05358,-6.1803 12.8335,-8.31244 20.17383,-13.74609 l 4.14844,-2.9043 c 8.90416,-6.8685 16.36572,-15.62776 21.19336,-25.71093 4.82763,-10.08316 7.02118,-21.48944 5.39062,-33.65625 -1.26071,14.56975 -13.51269,25.31695 -23.11523,35.79882 -6.1864,7.49745 -10.31988,15.8748 -15.61329,23.74805 l -0.66406,-0.002 c 3.91817,-6.74905 6.35502,-14.24782 6.73047,-22.70899 0.37546,-14.00708 -4.973,-25.84358 -3.58398,-39.80078 z m -232.94532,37.26758 c 6.747,15.28492 3.57909,35.16958 12.58399,49.38672 2.47319,4.69926 6.55942,8.83184 10.0918,12.46094 l -0.16407,0.18945 c -3.19654,-1.69484 -6.16273,-4.11937 -8.99414,-6.9707 -15.38594,-14.3441 -38.33359,-16.33724 -47.496092,-39.86133 1.243053,8.63137 2.753739,17.29389 7.689453,24.54492 16.576719,24.26009 34.209669,24.68194 62.042969,31.15625 -12.7388,-11.66743 -14.84241,-29.06815 -20.34766,-44.48047 -3.70117,-9.44194 -9.27582,-18.09717 -15.40625,-26.42578 z m 223.66797,0 c -6.13043,8.32861 -11.70508,16.98384 -15.40625,26.42578 -5.50525,15.41232 -7.60885,32.81304 -20.34765,44.48047 28.78938,-6.10047 45.10756,-6.22279 62.04296,-31.15625 4.93571,-7.25103 6.4464,-15.91355 7.68946,-24.54492 -9.16251,23.52409 -32.1082,25.51723 -47.49414,39.86133 -2.83141,2.85133 -5.79956,5.27586 -8.9961,6.9707 l -0.16406,-0.18945 c 3.53238,-3.6291 7.61861,-7.76168 10.0918,-12.46094 9.0049,-14.21714 5.83698,-34.1018 12.58398,-49.38672 z m -201.64258,37.26953 c 8.32719,12.71579 10.57854,31.5515 25.91797,37.69336 2.54638,1.52654 5.78241,1.35277 8.11524,3.03125 -2.9296,0.50394 -5.45842,-0.75816 -8.22266,-1.19141 -19.56934,-4.9979 -43.57462,1.27777 -58.26562,-17.69921 5.57586,12.39244 17.00981,22.35099 28.09179,26.33007 17.0462,6.59251 34.90259,-0.698 50.97657,-5.14843 2.30785,-0.68096 5.12709,-0.43007 7.27734,-1.31641 -8.94721,-2.08031 -17.43776,-5.33165 -24.49219,-12.35352 -9.81439,-10.48974 -18.75996,-21.31281 -29.39844,-29.3457 z m 179.61719,0 c -10.63848,8.03289 -19.58209,18.85597 -29.39648,29.3457 -7.05443,7.02187 -15.54693,10.27321 -24.49414,12.35352 2.15025,0.88634 4.96949,0.63545 7.27734,1.31641 16.07398,4.45043 33.93232,11.74094 50.97852,5.14843 11.08198,-3.97908 22.51593,-13.93763 28.09179,-26.33007 -14.691,18.97698 -38.69628,12.70131 -58.26562,17.69921 -2.76424,0.43325 -5.29501,1.69535 -8.22461,1.19141 2.33283,-1.67848 5.57081,-1.50471 8.11719,-3.03125 15.33943,-6.14186 17.58882,-24.97757 25.91601,-37.69336 z m -72.62305,41.16797 c -4.71825,-0.002 -9.42831,0.61862 -13.95117,1.94141 -2.87103,2.91616 -5.82433,-0.52139 -8.86328,-0.58789 -19.47289,-4.85516 -36.25695,5.18253 -52.41015,13.0957 -12.03784,5.34714 -27.80359,4.4488 -38.38868,-3.8418 5.23744,7.45769 12.24496,12.05396 19.47852,15.17969 13.4501,6.10684 29.45661,1.99934 40.58594,-6.79102 9.55087,-6.06107 17.76363,-17.99768 30.3457,-13.45312 -12.80424,6.72453 -24.50819,16.15192 -35.08984,28.26953 l 6.6289,6.2207 c 7.71579,-11.70339 17.979,-21.25504 28.35742,-28.67578 2.25102,-1.36663 4.62466,-3.06551 7.1211,-3.42773 12.74827,7.08786 24.1349,19.20415 34.41601,31.78711 2.19332,-2.00346 4.52226,-4.17741 6.32032,-6.50196 -10.66863,-11.70873 -22.33703,-20.87149 -34.89844,-27.52539 2.0874,-0.67943 4.45614,-0.8115 6.91211,-0.7539 6.77111,-0.46699 11.38429,4.9759 16.61914,8.75976 12.92997,11.14486 30.20722,18.50613 46.76172,11.53321 7.42128,-2.9989 14.60846,-8.3054 19.86914,-15.72071 -10.23202,8.22769 -25.66644,9.58236 -37.60352,4.55274 l -12.84179,-5.86328 c -8.5667,-5.17464 -18.98898,-8.19233 -29.36915,-8.19727 z"
                id="path5056" />
                <path
                id="path4708"
                d="m 141.69922,-18.574219 c -11.04494,4.854973 -23.40097,9.4683311 -30.06445,22.6386721 -4.68287,7.1205619 -4.80387,16.3913319 -8.10547,24.1464849 6.1158,-6.501993 15.58349,-13.160155 20.97851,-20.7246099 6.01849,-9.4997444 9.07864,-18.0112601 17.19141,-26.0605471 z m 164.51172,0 c 8.11277,8.049287 11.17487,16.5608027 17.19336,26.0605471 5.39502,7.5644549 14.86076,14.2226169 20.97656,20.7246099 -3.3016,-7.755152 -3.4226,-17.025923 -8.10547,-24.1464849 -6.66348,-13.170341 -19.01951,-17.7836991 -30.06445,-22.6386721 z M 111.91016,-1.609375 c -5.62925,1.6211189 -10.63239,5.4766012 -14.578129,11.03125 -9.091887,10.794409 -10.650938,24.955987 -6.882812,42.029297 1.29642,4.515656 -0.546937,8.745577 -0.285157,12.960937 2.670395,-6.196346 5.695046,-11.891942 11.576168,-15.880859 13.11411,-8.396211 16.72071,-12.842155 20.07618,-20.757812 3.94553,-9.307642 4.67865,-10.690112 4.76562,-19.0429692 -3.8045,12.0144002 -15.28958,17.0564642 -23.05273,25.1679692 -3.989646,4.42761 -7.185187,9.557822 -9.003909,14.990234 l -0.279297,-0.25 c 0.955858,-4.806688 2.87563,-9.125741 3.980468,-13.814453 3.465218,-12.678655 2.753188,-27.9402133 13.683598,-36.433594 z m 223.7207,0 c 10.93041,8.4933807 10.21837,23.754939 13.68359,36.433594 1.10484,4.688712 3.02461,9.007765 3.98047,13.814453 l -0.2793,0.25 c -1.81872,-5.432412 -5.01426,-10.562624 -9.0039,-14.990234 -7.76315,-8.111504 -19.24824,-13.153569 -23.05274,-25.1679692 0.087,8.3528572 0.82205,9.7353272 4.76758,19.0429692 3.35547,7.915658 6.96011,12.361601 20.07422,20.757812 5.88113,3.988917 8.90578,9.684513 11.57617,15.880859 0.26178,-4.21536 -1.58157,-8.445281 -0.28515,-12.960937 3.76813,-17.07331 2.20907,-31.234888 -6.88282,-42.029297 -3.94574,-5.5546488 -8.94887,-9.4101311 -14.57812,-11.03125 z M 88.582031,21.103516 c -0.285043,-0.06111 -0.440803,0.189404 -0.662109,0.314453 -7.621928,10.996064 -14.276223,19.314775 -13.947266,34.09375 -1.026473,18.187407 10.514507,34.765271 11.671875,51.917971 1.750611,-13.130771 10.807487,-22.406215 18.300779,-32.583987 -0.98775,4.349179 -2.13436,8.562369 -4.115232,12.345703 -8.209219,14.068624 -16.380096,30.769014 -10.720703,48.769534 -0.130895,0.19017 -0.315508,0.44085 -0.527344,0.31054 -2.27427,-5.94788 -2.663387,-12.7527 -4.253906,-19.08984 C 80.527063,100.23951 68.939767,86.139797 72.300781,66.609375 70.526838,70.847055 69.808642,75.6298 68.869141,80.25 c -1.983204,11.940394 -3.039316,19.305723 -0.126953,30.27344 3.53927,13.75705 18.448306,28.93333 24.466796,41.53125 l 0.822266,0.74609 c -0.876637,-6.83476 -1.323965,-14.19285 0.382812,-20.71094 2.59375,-10.43136 9.722618,-20.62507 11.718748,-31.37695 1.04045,-8.431763 -1.27928,-17.779819 -2.15625,-25.910156 2.70485,-3.676944 5.2104,-7.469552 7.08399,-11.609375 2.47318,-6.247039 1.43629,-15.135756 2.17773,-21.894531 -0.99633,2.877898 -2.71112,5.366165 -4.65039,7.816406 -9.081552,9.36475 -19.478768,18.977574 -21.455078,32.550782 -0.331541,1.92903 -0.437578,3.9336 -0.933593,5.808593 -0.389229,0.193565 -0.390205,-0.311196 -0.554688,-0.433593 l 1.107422,-16.830078 c 0.382341,-16.439189 -6.55998,-34.665617 1.830078,-49.107422 z m 270.746089,0 c 8.39005,14.441805 1.44969,32.668233 1.83204,49.107422 l 1.10546,16.830078 c -0.16448,0.122397 -0.1635,0.627158 -0.55273,0.433593 -0.49601,-1.874993 -0.60401,-3.879563 -0.93555,-5.808593 -1.9763,-13.573208 -12.37352,-23.186032 -21.45507,-32.550782 -1.93927,-2.450241 -3.65406,-4.938508 -4.65039,-7.816406 0.74144,6.758775 -0.2935,15.647492 2.17968,21.894531 1.87359,4.139823 4.37719,7.932431 7.08203,11.609375 -0.87697,8.130337 -3.19474,17.478394 -2.15429,25.910156 1.99613,10.75188 9.125,20.94559 11.71875,31.37695 1.70678,6.51809 1.25749,13.87618 0.38086,20.71094 l 0.82226,-0.74609 c 6.01849,-12.59792 20.92948,-27.7742 24.46875,-41.53125 2.91236,-10.967717 1.85431,-18.333046 -0.1289,-30.27344 -0.9395,-4.6202 -1.6577,-9.402945 -3.43164,-13.640625 3.36101,19.530422 -8.22629,33.630135 -12.02735,50.572265 -1.59052,6.33714 -1.97962,13.14196 -4.25391,19.08984 -0.21183,0.13031 -0.39645,-0.12037 -0.52734,-0.31054 5.65939,-18.00052 -2.50953,-34.70091 -10.71875,-48.769534 -1.98087,-3.783334 -3.12944,-7.996524 -4.11719,-12.345703 7.4933,10.177772 16.55019,19.453217 18.30078,32.583987 1.15738,-17.152701 12.69836,-33.730564 11.67188,-51.917971 0.32896,-14.778975 -6.32338,-23.097686 -13.94531,-34.09375 -0.2213,-0.125049 -0.37903,-0.375561 -0.66407,-0.314453 z M 102.84375,113.50781 c 1.38902,13.9572 -3.957486,25.7937 -3.582031,39.80078 0.375454,8.46117 2.810341,15.95994 6.728511,22.70899 l -0.66406,0.002 c -5.29341,-7.87325 -9.426875,-16.2506 -15.613279,-23.74805 -9.602539,-10.48187 -21.854528,-21.22907 -23.115235,-35.79882 -1.630562,12.16681 0.562984,23.57309 5.390625,33.65625 4.82764,10.08317 12.289201,18.84243 21.19336,25.71093 l 4.148437,2.9043 c 7.340332,5.43365 13.122202,7.56579 20.175782,13.74609 v -0.75976 c -5.40191,-10.17041 -4.7081,-22.25194 -5.57031,-34.58985 -0.86221,-12.33788 -3.28109,-24.93288 -6.60938,-36.13085 z m 242.22266,0 -2.48243,7.50196 c -3.32829,11.19797 -5.74521,23.79297 -6.60742,36.13085 -0.86221,12.3379 -0.1684,24.41944 -5.57031,34.58985 v 0.75976 c 7.05358,-6.1803 12.8335,-8.31244 20.17383,-13.74609 l 4.14844,-2.9043 c 8.90416,-6.8685 16.36572,-15.62776 21.19336,-25.71093 4.82763,-10.08316 7.02118,-21.48944 5.39062,-33.65625 -1.26071,14.56975 -13.51269,25.31695 -23.11523,35.79882 -6.1864,7.49745 -10.31988,15.8748 -15.61329,23.74805 l -0.66406,-0.002 c 3.91817,-6.74905 6.35502,-14.24782 6.73047,-22.70899 0.37546,-14.00708 -4.973,-25.84358 -3.58398,-39.80078 z m -232.94532,37.26758 c 6.747,15.28492 3.57909,35.16958 12.58399,49.38672 2.47319,4.69926 6.55942,8.83184 10.0918,12.46094 l -0.16407,0.18945 c -3.19654,-1.69484 -6.16273,-4.11937 -8.99414,-6.9707 -15.38594,-14.3441 -38.33359,-16.33724 -47.496092,-39.86133 1.243053,8.63137 2.753739,17.29389 7.689453,24.54492 16.576719,24.26009 34.209669,24.68194 62.042969,31.15625 -12.7388,-11.66743 -14.84241,-29.06815 -20.34766,-44.48047 -3.70117,-9.44194 -9.27582,-18.09717 -15.40625,-26.42578 z m 223.66797,0 c -6.13043,8.32861 -11.70508,16.98384 -15.40625,26.42578 -5.50525,15.41232 -7.60885,32.81304 -20.34765,44.48047 28.78938,-6.10047 45.10756,-6.22279 62.04296,-31.15625 4.93571,-7.25103 6.4464,-15.91355 7.68946,-24.54492 -9.16251,23.52409 -32.1082,25.51723 -47.49414,39.86133 -2.83141,2.85133 -5.79956,5.27586 -8.9961,6.9707 l -0.16406,-0.18945 c 3.53238,-3.6291 7.61861,-7.76168 10.0918,-12.46094 9.0049,-14.21714 5.83698,-34.1018 12.58398,-49.38672 z m -201.64258,37.26953 c 8.32719,12.71579 10.57854,31.5515 25.91797,37.69336 2.54638,1.52654 5.78241,1.35277 8.11524,3.03125 -2.9296,0.50394 -5.45842,-0.75816 -8.22266,-1.19141 -19.56934,-4.9979 -43.57462,1.27777 -58.26562,-17.69921 5.57586,12.39244 17.00981,22.35099 28.09179,26.33007 17.0462,6.59251 34.90259,-0.698 50.97657,-5.14843 2.30785,-0.68096 5.12709,-0.43007 7.27734,-1.31641 -8.94721,-2.08031 -17.43776,-5.33165 -24.49219,-12.35352 -9.81439,-10.48974 -18.75996,-21.31281 -29.39844,-29.3457 z m 179.61719,0 c -10.63848,8.03289 -19.58209,18.85597 -29.39648,29.3457 -7.05443,7.02187 -15.54693,10.27321 -24.49414,12.35352 2.15025,0.88634 4.96949,0.63545 7.27734,1.31641 16.07398,4.45043 33.93232,11.74094 50.97852,5.14843 11.08198,-3.97908 22.51593,-13.93763 28.09179,-26.33007 -14.691,18.97698 -38.69628,12.70131 -58.26562,17.69921 -2.76424,0.43325 -5.29501,1.69535 -8.22461,1.19141 2.33283,-1.67848 5.57081,-1.50471 8.11719,-3.03125 15.33943,-6.14186 17.58882,-24.97757 25.91601,-37.69336 z m -72.62305,41.16797 c -4.71825,-0.002 -9.42831,0.61862 -13.95117,1.94141 -2.87103,2.91616 -5.82433,-0.52139 -8.86328,-0.58789 -19.47289,-4.85516 -36.25695,5.18253 -52.41015,13.0957 -12.03784,5.34714 -27.80359,4.4488 -38.38868,-3.8418 5.23744,7.45769 12.24496,12.05396 19.47852,15.17969 13.4501,6.10684 29.45661,1.99934 40.58594,-6.79102 9.55087,-6.06107 17.76363,-17.99768 30.3457,-13.45312 -12.80424,6.72453 -24.50819,16.15192 -35.08984,28.26953 l 6.6289,6.2207 c 7.71579,-11.70339 17.979,-21.25504 28.35742,-28.67578 2.25102,-1.36663 4.62466,-3.06551 7.1211,-3.42773 12.74827,7.08786 24.1349,19.20415 34.41601,31.78711 2.19332,-2.00346 4.52226,-4.17741 6.32032,-6.50196 -10.66863,-11.70873 -22.33703,-20.87149 -34.89844,-27.52539 2.0874,-0.67943 4.45614,-0.8115 6.91211,-0.7539 6.77111,-0.46699 11.38429,4.9759 16.61914,8.75976 12.92997,11.14486 30.20722,18.50613 46.76172,11.53321 7.42128,-2.9989 14.60846,-8.3054 19.86914,-15.72071 -10.23202,8.22769 -25.66644,9.58236 -37.60352,4.55274 l -12.84179,-5.86328 c -8.5667,-5.17464 -18.98898,-8.19233 -29.36915,-8.19727 z"
                style="fill:url(#radialGradient4719);fill-opacity:1;stroke:#b98500;stroke-width:0.93904436;stroke-opacity:1"
                inkscape:connector-curvature="0" />
            </g>
            </svg>

            `;

        const doc = new DOMParser().parseFromString(svgSource, "image/svg+xml");

if (doc.querySelector("parsererror")) {
    console.error("Invalid SVG:", doc.querySelector("parsererror").textContent);
    return null;
}

const svg = doc.documentElement;

svg.setAttribute("viewBox", "0 0 323.7496 295.78787");
svg.setAttribute("width", "58");
svg.setAttribute("height", "53");
svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
svg.removeAttribute("version");

svg.removeAttribute("xmlns:dc");
svg.removeAttribute("xmlns:cc");
svg.removeAttribute("xmlns:rdf");
svg.removeAttribute("xmlns:svg");
svg.removeAttribute("xmlns:sodipodi");
svg.removeAttribute("xmlns:inkscape");

svg.querySelectorAll("metadata, namedview").forEach(el => el.remove());

svg.querySelectorAll("*").forEach(el => {
    [...el.attributes].forEach(attr => {
        if (attr.name.startsWith("inkscape:") || attr.name.startsWith("sodipodi:")) {
            el.removeAttribute(attr.name);
        }
    });
});

const defs = svg.querySelector("defs");

if (defs) {
    [...defs.children].forEach(el => {
        if (!["linearGradient4717", "radialGradient4719"].includes(el.id)) {
            el.remove();
        }
    });

    const stops = defs.querySelectorAll("#linearGradient4717 stop");

    if (stops.length >= 2) {
        stops[0].setAttribute("style", "stop-color:#ffd95a;stop-opacity:0.65");
        stops[1].setAttribute("style", "stop-color:#e6a700;stop-opacity:1");
    }
}

svg.querySelector("#path5056")?.remove();

const wreath = svg.querySelector("#path4708");

if (wreath) {
    wreath.removeAttribute("id");
    wreath.setAttribute(
        "style",
        "fill:url(#radialGradient4719);stroke:#b98500;stroke-width:0.939"
    );
}

const group = svg.querySelector("g");

if (group) {
    group.removeAttribute("id");
}

container.appendChild(document.importNode(svg, true));

return container;

    }

    destroyCharts() {
        this.charts.forEach((c) => c.destroy());
        this.charts = [];
    }

    createChartBox(canvas, showResetBtn = true) {
        const box = this.el("div", { className: "chart-box" });

        if (showResetBtn) {
            const resetBtn = this.el("button", {
                className: "reset-zoom-btn",
                textContent: "Reset Zoom",
                onClick: () => {
                    const chartInstance = this.charts.find(
                        (c) => c.canvas === canvas,
                    );
                    if (
                        chartInstance &&
                        typeof chartInstance.resetZoom === "function"
                    ) {
                        chartInstance.resetZoom();
                    }
                },
            });

            canvas.addEventListener("dblclick", () => {
                const chartInstance = this.charts.find(
                    (c) => c.canvas === canvas,
                );
                if (
                    chartInstance &&
                    typeof chartInstance.resetZoom === "function"
                ) {
                    chartInstance.resetZoom();
                }
            });

            box.appendChild(resetBtn);
        }

        box.appendChild(canvas);
        return box;
    }

    createSortableTable({
        columns,
        data,
        rowRenderer,
        defaultSortIndex = 0,
        defaultSortDir = "asc",
    }) {
        let sortIndex = defaultSortIndex;
        let sortDir = defaultSortDir;

        const table = this.el("table", { className: "timing-table" });
        const thead = this.el("thead");
        const tbody = this.el("tbody");
        table.appendChild(thead);
        table.appendChild(tbody);

        const updateTable = () => {
            const sortedData = [...data].sort((a, b) => {
                const col = columns[sortIndex];
                let valA = col.getValue ? col.getValue(a) : a[col.key];
                let valB = col.getValue ? col.getValue(b) : b[col.key];

                if (valA === undefined || valA === null) valA = "";
                if (valB === undefined || valB === null) valB = "";

                let isNumA = typeof valA === "number";
                let isNumB = typeof valB === "number";

                let numA = isNumA
                    ? valA
                    : parseFloat(String(valA).replace(/%/g, "").trim());
                let numB = isNumB
                    ? valB
                    : parseFloat(String(valB).replace(/%/g, "").trim());

                const isValidNumA =
                    !isNaN(numA) &&
                    String(valA).trim() !== "" &&
                    !/[a-zA-Z]{2,}/.test(String(valA).replace(/DNF/g, ""));
                const isValidNumB =
                    !isNaN(numB) &&
                    String(valB).trim() !== "" &&
                    !/[a-zA-Z]{2,}/.test(String(valB).replace(/DNF/g, ""));

                let cmp = 0;
                if (isValidNumA && isValidNumB) {
                    cmp = numA - numB;
                } else if (valA === "-" || valA === "DNF") {
                    cmp = 1;
                } else if (valB === "-" || valB === "DNF") {
                    cmp = -1;
                } else {
                    cmp = String(valA).localeCompare(String(valB), undefined, {
                        numeric: true,
                        sensitivity: "base",
                    });
                }
                return sortDir === "asc" ? cmp : -cmp;
            });

            while (thead.firstChild) thead.removeChild(thead.firstChild);
            const trHead = this.el("tr");
            columns.forEach((col, idx) => {
                const isSorted = idx === sortIndex;
                const arrowIcon = isSorted
                    ? sortDir === "asc"
                        ? "▲"
                        : "▼"
                    : "↕";

                const th = this.el(
                    "th",
                    {
                        style: {
                            cursor: "pointer",
                            userSelect: "none",
                            whiteSpace: "nowrap",
                            ...(col.style || {}),
                        },
                        onClick: () => {
                            if (sortIndex === idx) {
                                sortDir = sortDir === "asc" ? "desc" : "asc";
                            } else {
                                sortIndex = idx;
                                sortDir = col.defaultDir || "asc";
                            }
                            updateTable();
                        },
                    },
                    this.el("span", { textContent: col.label }),
                    this.el("span", {
                        className: `sort-icon ${isSorted ? "active" : "inactive"}`,
                        textContent: ` ${arrowIcon}`,
                    }),
                );
                trHead.appendChild(th);
            });
            thead.appendChild(trHead);

            while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
            sortedData.forEach((item, index) => {
                tbody.appendChild(rowRenderer(item, index));
            });
        };

        updateTable();
        return table;
    }

    render() {
        if (!this.data) return;
        this.destroyCharts();
        while (this.contentWrapper.firstChild)
            this.contentWrapper.removeChild(this.contentWrapper.firstChild);
        document.documentElement.style.setProperty("--card-bg", this.cardBg);

        if (this.currentView === "standings") this.renderStandingsView();
        else if (this.currentView === "form-status")
            this.renderFormStatusView();
        else if (this.currentView === "driver-dash")
            this.renderDriverDashboard();
        else if (this.currentView === "team-dash") this.renderTeamDashboard();
        else if (this.currentView === "compare-drivers")
            this.renderCompareDriversView();
        else if (this.currentView === "compare-teams")
            this.renderCompareTeamsView();
    }

    renderStandingsView() {
        const mainToggle = this.el(
            "div",
            { className: "standings-nav-section" },
            this.el(
                "div",
                { className: "standings-sub-nav" },
                this.el("button", {
                    className: `standings-nav-btn ${this.standingsMode === "drivers" ? "active" : ""}`,
                    textContent: "Drivers",
                    onClick: () => {
                        this.standingsMode = "drivers";
                        this.render();
                    },
                }),
                this.el("button", {
                    className: `standings-nav-btn ${this.standingsMode === "constructors" ? "active" : ""}`,
                    textContent: "Constructors",
                    onClick: () => {
                        this.standingsMode = "constructors";
                        this.render();
                    },
                }),
            ),
        );
        this.contentWrapper.appendChild(mainToggle);

        const info = this.getChampionshipInfo();

        if (this.standingsMode === "drivers") {
            const driverToggle = this.el(
                "div",
                { className: "standings-nav-section" },
                this.el(
                    "div",
                    { className: "standings-sub-nav" },
                    this.el("button", {
                        className: `standings-nav-btn ${this.driverSubMode === "total" ? "active" : ""}`,
                        textContent: "Total",
                        onClick: () => {
                            this.driverSubMode = "total";
                            this.render();
                        },
                    }),
                    this.el("button", {
                        className: `standings-nav-btn ${this.driverSubMode === "race" ? "active" : ""}`,
                        textContent: "Race by Race",
                        onClick: () => {
                            this.driverSubMode = "race";
                            this.render();
                        },
                    }),
                ),
            );
            this.contentWrapper.appendChild(driverToggle);
            if (this.driverSubMode === "total") this.renderDriversTotalTable();
            else this.renderDriversRaceTable();
            this.renderTopDriversChart();
            if (!info.soleDriver) {
                this.renderChampionshipScenarios("drivers");
            }
        } else {
            const constructorToggle = this.el(
                "div",
                { className: "standings-nav-section" },
                this.el(
                    "div",
                    { className: "standings-sub-nav" },
                    this.el("button", {
                        className: `standings-nav-btn ${this.constructorSubMode === "total" ? "active" : ""}`,
                        textContent: "Total",
                        onClick: () => {
                            this.constructorSubMode = "total";
                            this.render();
                        },
                    }),
                    this.el("button", {
                        className: `standings-nav-btn ${this.constructorSubMode === "race" ? "active" : ""}`,
                        textContent: "Race by Race",
                        onClick: () => {
                            this.constructorSubMode = "race";
                            this.render();
                        },
                    }),
                ),
            );
            this.contentWrapper.appendChild(constructorToggle);
            if (this.constructorSubMode === "total")
                this.renderConstructorsTotalTable();
            else this.renderConstructorsRaceTable();
            this.renderTopConstructorsChart();
            if (!info.soleConstructor) {
                this.renderChampionshipScenarios("constructors");
            }
        }
    }

    getNextChampionshipEvent(mode) {
        const config = this.getSeasonConfigSync();
        const remainingRaces = Array.isArray(config.remainingRaces)
            ? config.remainingRaces
            : [];
        if (!remainingRaces.length) return null;

        const race = remainingRaces[0];
        const getName = (item) =>
            this.normalizeGrandPrixName(
                item?.raceName ||
                    item?.grandPrix ||
                    item?.name ||
                    item?.meetingName,
            );
        const raceName = getName(race);
        const remainingSprints = Array.isArray(config.remainingSprints)
            ? config.remainingSprints
            : [];
        const sprintRemaining = remainingSprints.some((item) => {
            const sprintName =
                typeof item === "string"
                    ? this.normalizeGrandPrixName(item)
                    : getName(item);
            return (
                raceName === sprintName ||
                raceName.includes(sprintName.replace(" grand prix", "")) ||
                sprintName.includes(raceName.replace(" grand prix", ""))
            );
        });
        const raceRemaining = remainingRaces.some(
            (item) => getName(item) === raceName,
        );
        const eventMax =
            mode === "drivers"
                ? (raceRemaining ? 25 : 0) + (sprintRemaining ? 8 : 0)
                : (raceRemaining ? 43 : 0) + (sprintRemaining ? 15 : 0);
        const totalRemaining =
            mode === "drivers"
                ? config.maxDriverPointsRemaining
                : config.maxConstructorPointsRemaining;

        return {
            name:
                race.raceName ||
                race.grandPrix ||
                race.name ||
                race.meetingName ||
                "Next Grand Prix",
            race,
            sprintRemaining,
            eventMax,
            futureMax: Math.max(0, totalRemaining - eventMax),
            totalRacesLeft: remainingRaces.length,
        };
    }

    getPossibleEventPoints(mode, sprintRemaining) {
        const racePoints = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1, 0];
        const sprintPoints = [8, 7, 6, 5, 4, 3, 2, 1, 0];
        const addSets = (a, b) => [
            ...new Set(a.flatMap((x) => b.map((y) => x + y))),
        ];
        const teamPoints = (scores) => {
            const totals = new Set();
            for (let i = 0; i < scores.length; i++) {
                for (let j = 0; j < scores.length; j++) {
                    if (i !== j) totals.add(scores[i] + scores[j]);
                }
            }
            return [...totals];
        };
        if (mode === "drivers") {
            const points = sprintRemaining
                ? addSets(racePoints, sprintPoints)
                : racePoints;
            return [...new Set(points)].sort((a, b) => a - b);
        }
        const raceTeamPoints = teamPoints(racePoints);
        const sprintTeamPoints = teamPoints(sprintPoints);
        const points = sprintRemaining
            ? addSets(raceTeamPoints, sprintTeamPoints)
            : raceTeamPoints;
        return [...new Set(points)].sort((a, b) => a - b);
    }

    getChampionshipCountback(item, mode) {
        const counts = Array(21).fill(0);
        const drivers =
            mode === "drivers"
                ? [item]
                : (this.data?.drivers || []).filter(
                      (driver) => driver.car === item.teamName,
                  );
        drivers.forEach((driver) => {
            (driver.raceResults || []).forEach((result) => {
                const position = Number.parseInt(result.pos, 10);
                if (
                    Number.isInteger(position) &&
                    position >= 1 &&
                    position <= 20
                )
                    counts[position]++;
            });
        });
        return counts.slice(1);
    }

    canRivalWinTiebreaker(rival, leader, mode, totalRacesLeft) {
        const rCounts = [...this.getChampionshipCountback(rival.item, mode)];
        const lCounts = [...this.getChampionshipCountback(leader.item, mode)];
        rCounts[0] += totalRacesLeft;
        for (let i = 0; i < rCounts.length; i++) {
            if (rCounts[i] !== lCounts[i]) {
                return rCounts[i] > lCounts[i];
            }
        }
        return true;
    }

    renderChampionshipScenarios(mode) {
        const info = this.getChampionshipInfo();
        const isDrivers = mode === "drivers";
        const entries = isDrivers ? info.driverAlive : info.constructorAlive;
        const leaderPoints = isDrivers
            ? info.leaderDriverPoints
            : info.leaderConstructorPoints;
        const alive = entries
            .filter((entry) => entry.canWin)
            .sort((a, b) => b.points - a.points);
        const section = document.createElement("section");
        section.className = "championship-scenarios-section";
        const title = document.createElement("h3");
        title.textContent = isDrivers
            ? "Drivers still mathematically in contention"
            : "Constructors still mathematically in contention";
        Object.assign(title.style, {
            fontSize: "1.1rem",
            fontWeight: "700",
            margin: "28px 0 12px",
        });
        section.appendChild(title);
        if (!alive.length) {
            const p = document.createElement("p");
            p.textContent =
                "No contenders remain mathematically in contention.";
            section.appendChild(p);
            this.contentWrapper.appendChild(section);
            return;
        }
        const table = document.createElement("table");
        table.className = "standings-table championship-scenarios-table";
        Object.assign(table.style, {
            width: "100%",
            minWidth: "760px",
            borderCollapse: "collapse",
            fontSize: "0.88rem",
        });
        const headers = [
            isDrivers ? "Driver" : "Constructor",
            "Points",
            "Gap to leader",
        ];
        const thead = document.createElement("thead");
        const headRow = document.createElement("tr");
        headers.forEach((label) => {
            const th = document.createElement("th");
            th.textContent = label;
            Object.assign(th.style, {
                textAlign: "left",
                padding: "10px 12px",
                borderBottom: `2px solid ${this.gridColor}`,
                whiteSpace: "nowrap",
            });
            headRow.appendChild(th);
        });
        thead.appendChild(headRow);
        table.appendChild(thead);
        const tbody = document.createElement("tbody");
        alive.forEach((entry) => {
            const tr = document.createElement("tr");
            const name = isDrivers
                ? entry.item.driverName
                : entry.item.teamName;
            const gapText =
                entry.points === leaderPoints
                    ? "Leader"
                    : `-${leaderPoints - entry.points}`;
            const values = [name, entry.points, gapText];
            values.forEach((value, index) => {
                const td = document.createElement("td");
                td.textContent = String(value);
                Object.assign(td.style, {
                    padding: "10px 12px",
                    borderBottom: `1px solid ${this.gridColor}`,
                    color: this.textColor,
                    verticalAlign: "top",
                    whiteSpace: "nowrap",
                });
                if (index === 0) td.style.fontWeight = "600";
                tr.appendChild(td);
            });
            tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        const tableWrap = document.createElement("div");
        tableWrap.className = "table-responsive standings-table-wrap";
        tableWrap.style.overflowX = "auto";
        tableWrap.appendChild(table);
        section.appendChild(tableWrap);
        this.renderNextRaceTitleCard(section, mode, info, alive);
        this.contentWrapper.appendChild(section);
    }

    renderNextRaceTitleCard(section, mode, info, alive) {
        const isDrivers = mode === "drivers";
        const leader = alive[0];
        if (!leader) return;

        const nextEvent = this.getNextChampionshipEvent(mode);
        if (!nextEvent || nextEvent.eventMax <= 0) return;

        const rivals = alive.filter((entry) => entry.item !== leader.item);
        if (!rivals.length) return;

        const racePtsMap = isDrivers
            ? [
                  { pos: "1st", pts: 25 },
                  { pos: "2nd", pts: 18 },
                  { pos: "3rd", pts: 15 },
                  { pos: "4th", pts: 12 },
                  { pos: "5th", pts: 10 },
                  { pos: "6th", pts: 8 },
                  { pos: "7th", pts: 6 },
                  { pos: "8th", pts: 4 },
                  { pos: "9th", pts: 2 },
                  { pos: "10th", pts: 1 },
                  { pos: "11th or lower / DNF", pts: 0 },
              ]
            : [
                  { pos: "1st+2nd", pts: 43 },
                  { pos: "1st+3rd", pts: 40 },
                  { pos: "1st+4th", pts: 37 },
                  { pos: "2nd+3rd", pts: 33 },
                  { pos: "2nd+4th", pts: 30 },
                  { pos: "3rd+4th", pts: 27 },
                  { pos: "No points / DNF", pts: 0 },
              ];

        const sprintPtsMap = nextEvent.sprintRemaining
            ? isDrivers
                ? [
                      { pos: "1st in Sprint", pts: 8 },
                      { pos: "2nd in Sprint", pts: 7 },
                      { pos: "3rd in Sprint", pts: 6 },
                      { pos: "4th in Sprint", pts: 5 },
                      { pos: "5th in Sprint", pts: 4 },
                      { pos: "6th in Sprint", pts: 3 },
                      { pos: "7th in Sprint", pts: 2 },
                      { pos: "8th in Sprint", pts: 1 },
                      { pos: "No Sprint points", pts: 0 },
                  ]
                : [
                      { pos: "Sprint 1st+2nd", pts: 15 },
                      { pos: "Sprint 1st+3rd", pts: 14 },
                      { pos: "Sprint 2nd+3rd", pts: 13 },
                      { pos: "No Sprint points", pts: 0 },
                  ]
            : [{ pos: "", pts: 0 }];

        const generatedScenarios = [];
        const seenPts = new Set();

        racePtsMap.forEach((r) => {
            sprintPtsMap.forEach((s) => {
                const totalPts = r.pts + s.pts;
                if (!seenPts.has(totalPts)) {
                    seenPts.add(totalPts);
                    const labelParts = [
                        r.pos !== "11th or lower / DNF" &&
                        r.pos !== "No points / DNF"
                            ? `${r.pos} in GP (${r.pts} pts)`
                            : `0 pts in GP`,
                    ];
                    if (nextEvent.sprintRemaining && s.pts > 0) {
                        labelParts.push(`${s.pos} (${s.pts} pts)`);
                    }
                    generatedScenarios.push({
                        label: labelParts.join(" + "),
                        pts: totalPts,
                    });
                }
            });
        });

        generatedScenarios.sort((a, b) => b.pts - a.pts);

        const possibleScores = this.getPossibleEventPoints(
            mode,
            nextEvent.sprintRemaining,
        );

        const validScenarios = [];
        let minGuaranteeScenario = null;

        generatedScenarios.forEach((scenario) => {
            const limits = rivals.map((rival) => {
                const canRivalWinTie = this.canRivalWinTiebreaker(
                    rival,
                    leader,
                    mode,
                    nextEvent.totalRacesLeft,
                );
                const maxMathPoints =
                    leader.points +
                    scenario.pts -
                    rival.points -
                    nextEvent.futureMax -
                    (canRivalWinTie ? 1 : 0);

                let maxRealScore = -1;
                for (let i = possibleScores.length - 1; i >= 0; i--) {
                    if (possibleScores[i] <= maxMathPoints) {
                        maxRealScore = possibleScores[i];
                        break;
                    }
                }
                return { rival, maxRealScore };
            });

            const isGuaranteed = limits.every(
                (l) => l.maxRealScore >= nextEvent.eventMax,
            );

            if (isGuaranteed) {
                if (
                    !minGuaranteeScenario ||
                    scenario.pts < minGuaranteeScenario.pts
                ) {
                    minGuaranteeScenario = scenario;
                }
            } else if (limits.some((l) => l.maxRealScore >= 0)) {
                validScenarios.push({ scenario, limits });
            }
        });

        if (!minGuaranteeScenario && !validScenarios.length) return;

        const leaderName = isDrivers
            ? leader.item.driverName
            : leader.item.teamName;

        const card = document.createElement("div");
        card.className = "championship-clinch-card";
        Object.assign(card.style, {
            marginTop: "18px",
            padding: "16px",
            border: `1px solid ${this.gridColor}`,
            borderLeft: "4px solid #eab308",
            borderRadius: "10px",
            background: this.cardBg,
        });

        const heading = document.createElement("h3");
        heading.textContent = `${leaderName} can clinch the title at the ${nextEvent.name}`;
        Object.assign(heading.style, {
            margin: "0 0 6px",
            fontSize: "1.05rem",
            fontWeight: "700",
            color: this.textColor,
        });
        card.appendChild(heading);

        const maxLabel = isDrivers
            ? nextEvent.sprintRemaining
                ? "33 points (25 for Grand Prix + 8 for Sprint)"
                : "25 points for Grand Prix"
            : nextEvent.sprintRemaining
              ? "58 points (43 for Grand Prix + 15 for Sprint)"
              : "43 points for Grand Prix";

        const pDesc = document.createElement("p");
        pDesc.textContent = `Maximum available this weekend: ${maxLabel}.`;
        card.appendChild(pDesc);

        if (minGuaranteeScenario) {
            const guaranteeBox = document.createElement("div");
            Object.assign(guaranteeBox.style, {
                padding: "10px 12px",
                marginBottom: "12px",
                borderRadius: "6px",
                background: "rgba(234, 179, 8, 0.15)",
                border: "1px solid #eab308",
                fontWeight: "600",
                fontSize: "0.88rem",
            });
            guaranteeBox.textContent = `Guaranteed title: ${leaderName} clinches regardless of rivals' results by finishing at least ${minGuaranteeScenario.label}.`;
            card.appendChild(guaranteeBox);
        }

        if (validScenarios.length) {
            const table = document.createElement("table");
            table.className = "standings-table championship-scenarios-table";
            Object.assign(table.style, {
                width: "100%",
                minWidth: "520px",
                borderCollapse: "collapse",
                fontSize: "0.85rem",
            });

            const headers = [
                "Leader's result",
                ...rivals.map((rival) =>
                    isDrivers ? rival.item.driverName : rival.item.teamName,
                ),
            ];
            const thead = document.createElement("thead");
            const headerRow = document.createElement("tr");
            headers.forEach((label) => {
                const th = document.createElement("th");
                th.textContent = label;
                Object.assign(th.style, {
                    textAlign: "left",
                    padding: "8px",
                    borderBottom: `2px solid ${this.gridColor}`,
                });
                headerRow.appendChild(th);
            });
            thead.appendChild(headerRow);
            table.appendChild(thead);

            const body = document.createElement("tbody");

            validScenarios.forEach(({ scenario, limits }) => {
                const tr = document.createElement("tr");
                const cells = [
                    scenario.label,
                    ...limits.map((limit) => {
                        const allowed = limit.maxRealScore;
                        if (allowed < 0) {
                            return isDrivers
                                ? "Must score 0 points (11th or lower / DNF)"
                                : "Both drivers must score 0 points (11th or lower / DNF)";
                        }
                        if (allowed >= nextEvent.eventMax) {
                            return "Any result";
                        }
                        if (isDrivers) {
                            return allowed === 0
                                ? "Must score 0 points (11th or lower / DNF)"
                                : `Must score no more than ${allowed} point${allowed === 1 ? "" : "s"}`;
                        } else {
                            return allowed === 0
                                ? "Both drivers must score 0 points (11th or lower / DNF)"
                                : `Team results must total no more than ${allowed} points`;
                        }
                    }),
                ];

                cells.forEach((value) => {
                    const td = document.createElement("td");
                    td.textContent = String(value);
                    Object.assign(td.style, {
                        padding: "8px",
                        borderBottom: `1px solid ${this.gridColor}`,
                        color: this.textColor,
                        verticalAlign: "top",
                    });
                    tr.appendChild(td);
                });
                body.appendChild(tr);
            });

            table.appendChild(body);

            const wrap = document.createElement("div");
            wrap.className = "table-responsive";
            wrap.style.overflowX = "auto";
            wrap.appendChild(table);
            card.appendChild(wrap);
        }

        section.appendChild(card);
    }

    renderDriversTotalTable() {
        const leaderDriver =
            this.data.drivers.find((d) => parseInt(d.pos, 10) === 1) ||
            this.data.drivers[0];
        const leaderPts = leaderDriver ? parseFloat(leaderDriver.pts) || 0 : 0;

        const columns = [
            {
                label: "Pos",
                key: "pos",
                getValue: (d) => parseInt(d.pos, 10),
                style: { textAlign: "left" },
            },
            {
                label: "Driver",
                key: "driverName",
                style: { textAlign: "left" },
            },
            {
                label: "Team",
                key: "car",
                style: { textAlign: "left" },
            },
            {
                label: "Points",
                key: "pts",
                getValue: (d) => parseFloat(d.pts),
                style: { textAlign: "center" },
                defaultDir: "desc",
            },
            {
                label: "Gap",
                key: "gap",
                getValue: (d) => (parseFloat(d.pts) || 0) - leaderPts,
                style: { textAlign: "center" },
                defaultDir: "desc",
            },
        ];

        const table = this.createSortableTable({
            columns,
            data: this.data.drivers,
            defaultSortIndex: 0,
            defaultSortDir: "asc",
            rowRenderer: (d) => {
                const status = this.getDriverChampionshipStatus(d);
                const driverPts = parseFloat(d.pts) || 0;
                const diff = driverPts - leaderPts;
                const gapText = diff === 0 ? "-" : diff;

                return this.el(
                    "tr",
                    { className: this.getChampionshipRowClass(status) },
                    this.el(
                        "td",
                        {
                            className: "standings-pos",
                            style: { textAlign: "left" },
                        },
                        this.el("strong", { textContent: d.pos }),
                    ),
                    this.el(
                        "td",
                        { className: "standings-driver" },
                        this.el(
                            "div",
                            { className: "driver-cell-container" },
                            d.driverImage
                                ? this.el("img", {
                                      src: d.driverImage,
                                      className: "standings-avatar",
                                      alt: d.driverName,
                                  })
                                : null,
                            this.el(
                                "span",
                                { className: "desktop-name" },
                                d.driverName,
                            ),
                            this.el(
                                "span",
                                { className: "mobile-code" },
                                d.driverCode ||
                                    d.driverName.substring(0, 3).toUpperCase(),
                            ),
                            this.createChampionshipStatus(status),
                        ),
                    ),
                    this.el(
                        "td",
                        { className: "standings-team" },
                        this.el(
                            "div",
                            { className: "driver-cell-container" },
                            d.teamLogo
                                ? this.el("img", {
                                      src: d.teamLogo,
                                      className:
                                          [
                                              "Aston Martin",
                                              "Cadillac",
                                              "Haas F1 Team",
                                          ].includes(d.car) && !this.isLight
                                              ? "standings-team-logo invert-in-dark"
                                              : "standings-team-logo",
                                      alt: d.car,
                                  })
                                : null,
                            this.el(
                                "span",
                                { className: "team-name-text" },
                                d.car,
                            ),
                        ),
                    ),
                    this.el(
                        "td",
                        {
                            className: "standings-points",
                            style: { textAlign: "center" },
                        },
                        this.el("strong", { textContent: d.pts }),
                    ),
                    this.el(
                        "td",
                        {
                            className: "standings-gap",
                            style: { textAlign: "center" },
                        },
                        this.el("span", { textContent: gapText }),
                    ),
                );
            },
        });

        if (table) {
            table.className = "standings-table table table-sm table-hover";

            if (!this.isLight) {
                table.classList.add("table-dark");
            }
            table.style.width = "100%";
            table.style.tableLayout = "fixed";
            table.style.fontSize = "0.85rem";

            const colgroup = document.createElement("colgroup");

            const colPos = document.createElement("col");
            colPos.style.width = "10%";

            const colDriver = document.createElement("col");
            colDriver.style.width = "32%";

            const colTeam = document.createElement("col");
            colTeam.style.width = "28%";

            const colPoints = document.createElement("col");
            colPoints.style.width = "15%";

            const colGap = document.createElement("col");
            colGap.style.width = "15%";

            colgroup.appendChild(colPos);
            colgroup.appendChild(colDriver);
            colgroup.appendChild(colTeam);
            colgroup.appendChild(colPoints);
            colgroup.appendChild(colGap);

            table.insertBefore(colgroup, table.firstChild);
        }

        this.contentWrapper.appendChild(
            this.el(
                "div",
                { className: "table-responsive standings-table-wrap" },
                table,
            ),
        );
    }

    renderDriversRaceTable() {
        const gps = this.getAllGrandsPrix();
        const table = this.el("table", { className: "timing-table" });
        const headerRow = this.el(
            "tr",
            {},
            this.el("th", { textContent: "Pos", style: { width: "40px" } }),
            this.el("th", { textContent: "Driver" }),
            this.el("th", { textContent: "Team" }),
            this.el("th", {
                textContent: "Total",
                style: { textAlign: "right" },
            }),
            ...gps.map((gp) =>
                this.el("th", {
                    textContent: gp,
                    style: { textAlign: "center" },
                }),
            ),
        );
        const thead = this.el("thead", {}, headerRow);
        const tbody = this.el("tbody");

        this.data.drivers.forEach((d) => {
            const tr = this.el(
                "tr",
                {},
                this.el("td", {}, this.el("strong", { textContent: d.pos })),
                this.el(
                    "td",
                    {},
                    this.el(
                        "div",
                        { className: "driver-cell-container" },
                        d.driverImage
                            ? this.el("img", {
                                  src: d.driverImage,
                                  className: "standings-avatar",
                                  alt: d.driverName,
                              })
                            : null,
                        this.el(
                            "span",
                            { className: "desktop-name" },
                            d.driverName,
                        ),
                        this.el(
                            "span",
                            { className: "mobile-code" },
                            d.driverCode ||
                                d.driverName.substring(0, 3).toUpperCase(),
                        ),
                    ),
                ),
                this.el(
                    "td",
                    {},
                    this.el(
                        "div",
                        { className: "driver-cell-container" },
                        d.teamLogo
                            ? this.el("img", {
                                  src: d.teamLogo,
                                  className:
                                      [
                                          "Aston Martin",
                                          "Cadillac",
                                          "Haas F1 Team",
                                      ].includes(d.car) && !this.isLight
                                          ? "standings-team-logo invert-in-dark"
                                          : "standings-team-logo",
                                  alt: d.car,
                              })
                            : null,
                        this.el("span", { className: "team-name-text" }, d.car),
                    ),
                ),
                this.el(
                    "td",
                    { style: { textAlign: "right" } },
                    this.el("strong", { textContent: d.pts }),
                ),
            );

            gps.forEach((gp) => {
                const tdRace = this.el("td", {
                    style: { textAlign: "center" },
                });
                const res = d.raceResults
                    ? d.raceResults.find((r) => r.grandPrix === gp)
                    : null;
                if (res) {
                    const posNum = parseInt(res.pos, 10);
                    const suffix = isNaN(posNum)
                        ? ""
                        : posNum === 1
                          ? "st"
                          : posNum === 2
                            ? "nd"
                            : posNum === 3
                              ? "rd"
                              : "th";
                    tdRace.textContent = `${res.pts} (${res.pos}${suffix})`;

                    if (posNum === 1) tdRace.className = "podium-first";
                    else if (posNum === 2) tdRace.className = "podium-second";
                    else if (posNum === 3) tdRace.className = "podium-third";
                    else if (isNaN(posNum))
                        tdRace.className = "non-numeric-result";
                } else {
                    tdRace.textContent = "-";
                    tdRace.style.color = "#8b949e";
                }
                tr.appendChild(tdRace);
            });

            tbody.appendChild(tr);
        });

        table.appendChild(thead);
        table.appendChild(tbody);
        const tableWrapper = this.el(
            "div",
            { className: "standings-table-wrap" },
            table,
        );
        tableWrapper.style.overflowX = "auto";
        tableWrapper.style.width = "100%";

        this.contentWrapper.appendChild(tableWrapper);
    }

    renderConstructorsTotalTable() {
        const leaderConstructor =
            this.data.constructors.find((c) => parseInt(c.pos, 10) === 1) ||
            this.data.constructors[0];
        const leaderPts = leaderConstructor
            ? parseFloat(leaderConstructor.pts) || 0
            : 0;

        const columns = [
            {
                label: "Pos",
                key: "pos",
                getValue: (c) => parseInt(c.pos, 10),
                style: { textAlign: "left" },
            },
            {
                label: "Team",
                key: "teamName",
                style: { textAlign: "left" },
            },
            {
                label: "Points",
                key: "pts",
                getValue: (c) => parseFloat(c.pts),
                style: { textAlign: "center" },
                defaultDir: "desc",
            },
            {
                label: "Gap",
                key: "gap",
                getValue: (c) => (parseFloat(c.pts) || 0) - leaderPts,
                style: { textAlign: "center" },
                defaultDir: "desc",
            },
        ];

        const table = this.createSortableTable({
            columns,
            data: this.data.constructors,
            defaultSortIndex: 0,
            defaultSortDir: "asc",
            rowRenderer: (c) => {
                const status = this.getConstructorChampionshipStatus(c);
                const constructorPts = parseFloat(c.pts) || 0;
                const diff = constructorPts - leaderPts;
                const gapText = diff === 0 ? "-" : diff;

                return this.el(
                    "tr",
                    { className: this.getChampionshipRowClass(status) },
                    this.el(
                        "td",
                        {
                            className: "standings-pos",
                            style: { textAlign: "left" },
                        },
                        this.el("strong", { textContent: c.pos }),
                    ),
                    this.el(
                        "td",
                        { className: "standings-team" },
                        this.el(
                            "div",
                            { className: "driver-cell-container" },
                            c.teamLogo
                                ? this.el("img", {
                                      src: c.teamLogo,
                                      className:
                                          [
                                              "Aston Martin",
                                              "Cadillac",
                                              "Haas F1 Team",
                                          ].includes(c.teamName) &&
                                          !this.isLight
                                              ? "standings-team-logo invert-in-dark"
                                              : "standings-team-logo",
                                      alt: c.teamName,
                                  })
                                : null,
                            this.el(
                                "span",
                                { className: "desktop-name" },
                                c.teamName,
                            ),
                            this.el(
                                "span",
                                { className: "mobile-code" },
                                c.teamName.substring(0, 3).toUpperCase(),
                            ),
                            this.createChampionshipStatus(status),
                        ),
                    ),
                    this.el(
                        "td",
                        {
                            className: "standings-points",
                            style: { textAlign: "center" },
                        },
                        this.el("strong", { textContent: c.pts }),
                    ),
                    this.el(
                        "td",
                        {
                            className: "standings-gap",
                            style: { textAlign: "center" },
                        },
                        this.el("span", { textContent: gapText }),
                    ),
                );
            },
        });

        if (table) {
            table.className = "standings-table table table-sm table-hover";

            if (!this.isLight) {
                table.classList.add("table-dark");
            }
            table.style.width = "100%";
            table.style.tableLayout = "fixed";
            table.style.fontSize = "0.85rem";

            const colgroup = document.createElement("colgroup");

            const colPos = document.createElement("col");
            colPos.style.width = "15%";

            const colTeam = document.createElement("col");
            colTeam.style.width = "45%";

            const colPoints = document.createElement("col");
            colPoints.style.width = "20%";

            const colGap = document.createElement("col");
            colGap.style.width = "20%";

            colgroup.appendChild(colPos);
            colgroup.appendChild(colTeam);
            colgroup.appendChild(colPoints);
            colgroup.appendChild(colGap);

            table.insertBefore(colgroup, table.firstChild);
        }

        this.contentWrapper.appendChild(
            this.el(
                "div",
                { className: "table-responsive standings-table-wrap" },
                table,
            ),
        );
    }

    renderConstructorsRaceTable() {
        const gps = this.getAllGrandsPrix();
        const table = this.el("table", {
            className: "timing-table",
            style: { width: "100%" },
        });

        const headerRow = this.el(
            "tr",
            {},
            this.el("th", {
                textContent: "Pos",
                style: { width: "60px", textAlign: "center" },
            }),
            this.el("th", { textContent: "Team" }),
            this.el("th", {
                textContent: "Total",
                style: { textAlign: "right", width: "90px" },
            }),
            ...gps.map((gp) =>
                this.el("th", {
                    textContent: gp,
                    style: { textAlign: "center" },
                }),
            ),
        );
        const thead = this.el("thead", {}, headerRow);
        const tbody = this.el("tbody");

        this.data.constructors.forEach((c) => {
            const tr = this.el(
                "tr",
                {},
                this.el(
                    "td",
                    { style: { textAlign: "center" } },
                    this.el("strong", { textContent: c.pos }),
                ),
                this.el(
                    "td",
                    {},
                    this.el(
                        "div",
                        { className: "driver-cell-container" },
                        c.teamLogo
                            ? this.el("img", {
                                  src: c.teamLogo,
                                  className:
                                      [
                                          "Aston Martin",
                                          "Cadillac",
                                          "Haas F1 Team",
                                      ].includes(c.teamName) && !this.isLight
                                          ? "standings-team-logo invert-in-dark"
                                          : "standings-team-logo",
                                  alt: c.teamName,
                              })
                            : null,
                        this.el(
                            "span",
                            { className: "desktop-name" },
                            c.teamName,
                        ),
                        this.el(
                            "span",
                            { className: "mobile-code" },
                            c.teamName.substring(0, 3).toUpperCase(),
                        ),
                    ),
                ),
                this.el(
                    "td",
                    { style: { textAlign: "right" } },
                    this.el("strong", { textContent: c.pts }),
                ),
            );

            gps.forEach((gp) => {
                let gpPts = 0;
                let hasData = false;
                this.data.drivers.forEach((d) => {
                    if (d.raceResults) {
                        const res = d.raceResults.find(
                            (r) => r.grandPrix === gp,
                        );
                        if (res && res.car === c.teamName) {
                            hasData = true;
                            gpPts += parseFloat(res.pts) || 0;
                        }
                    }
                });

                const tdRace = this.el("td", {
                    style: { textAlign: "center" },
                });
                if (hasData) {
                    tdRace.textContent = gpPts;
                } else {
                    tdRace.textContent = "-";
                    tdRace.style.color = "#8b949e";
                }
                tr.appendChild(tdRace);
            });

            tbody.appendChild(tr);
        });

        table.appendChild(thead);
        table.appendChild(tbody);
        const tableWrapper = this.el(
            "div",
            { className: "standings-table-wrap" },
            table,
        );
        tableWrapper.style.overflowX = "auto";
        tableWrapper.style.width = "100%";

        this.contentWrapper.appendChild(tableWrapper);
    }

    renderFormStatusView() {
        const filterNav = this.el(
            "div",
            { className: "standings-sub-nav" },
            this.el("button", {
                className: `standings-nav-btn ${this.formSpan === 5 ? "active" : ""}`,
                textContent: "Last 5 GPs",
                onClick: () => {
                    this.formSpan = 5;
                    this.render();
                },
            }),
            this.el("button", {
                className: `standings-nav-btn ${this.formSpan === 10 ? "active" : ""}`,
                textContent: "Last 10 GPs",
                onClick: () => {
                    this.formSpan = 10;
                    this.render();
                },
            }),
            this.el("button", {
                className: `standings-nav-btn ${this.formSpan === "all" ? "active" : ""}`,
                textContent: "All GPs",
                onClick: () => {
                    this.formSpan = "all";
                    this.render();
                },
            }),
        );

        const gps = this.getAllGrandsPrix();
        const selectedGps =
            this.formSpan === "all"
                ? gps
                : gps.slice(-Math.min(this.formSpan, gps.length));
        const count = selectedGps.length;

        const driverStats = this.data.drivers.map((d) => {
            let pts = 0;
            selectedGps.forEach((gp) => {
                const res = d.raceResults?.find((r) => r.grandPrix === gp);
                if (res) pts += parseFloat(res.pts) || 0;
            });
            const avg = count ? (pts / count).toFixed(2) : "0.00";
            return { driver: d, totalPts: pts, avgPts: parseFloat(avg) };
        });
        driverStats.sort((a, b) => b.avgPts - a.avgPts);
        const top5Drivers = driverStats.slice(0, 5);

        const teamStats = this.data.constructors.map((c) => {
            let pts = 0;
            selectedGps.forEach((gp) => {
                this.data.drivers.forEach((d) => {
                    const res = d.raceResults?.find((r) => r.grandPrix === gp);
                    if (res && res.car === c.teamName)
                        pts += parseFloat(res.pts) || 0;
                });
            });
            const avg = count ? (pts / count).toFixed(2) : "0.00";
            return {
                teamName: c.teamName,
                totalPts: pts,
                avgPts: parseFloat(avg),
                color: this.getTeamColor(c.teamName),
            };
        });
        teamStats.sort((a, b) => b.avgPts - a.avgPts);
        const top5Teams = teamStats.slice(0, 5);

        const chartsGrid = this.el("div", { className: "charts-grid" });
        const driverCanvas = this.el("canvas");
        const teamCanvas = this.el("canvas");

        chartsGrid.appendChild(this.createChartBox(driverCanvas));
        chartsGrid.appendChild(this.createChartBox(teamCanvas));

        const infoLabel = this.el("div", {
            style: { marginBottom: "15px", opacity: "0.8", fontSize: "0.9em" },
            textContent: `Form status analysis based on ${count} Grands Prix (${selectedGps.join(", ")})`,
        });

        this.contentWrapper.appendChild(filterNav);
        this.contentWrapper.appendChild(infoLabel);
        this.contentWrapper.appendChild(chartsGrid);

        this.charts.push(
            new Chart(driverCanvas, {
                type: "bar",
                data: {
                    labels: top5Drivers.map(
                        (d) => d.driver.driverCode || d.driver.driverName,
                    ),
                    datasets: [
                        {
                            label: `Avg Points/Race (Last ${count} GPs)`,
                            data: top5Drivers.map((d) => d.avgPts),
                            backgroundColor: top5Drivers.map((d) =>
                                this.getTeamColor(d.driver.car),
                            ),
                        },
                    ],
                },
                options: this.getChartOptions(`Top 5 Drivers by Avg Points`),
            }),
        );

        this.charts.push(
            new Chart(teamCanvas, {
                type: "bar",
                data: {
                    labels: top5Teams.map((t) => t.teamName),
                    datasets: [
                        {
                            label: `Avg Points/Race (Last ${count} GPs)`,
                            data: top5Teams.map((t) => t.avgPts),
                            backgroundColor: top5Teams.map((t) => t.color),
                        },
                    ],
                },
                options: this.getChartOptions(
                    `Top 5 Constructors by Avg Points`,
                ),
            }),
        );
    }

    renderTopDriversChart() {
        const gps = this.getAllGrandsPrix();
        if (!gps.length || !this.data.drivers.length) return;

        const chartCanvas = this.el("canvas");
        const box = this.createChartBox(chartCanvas);
        this.contentWrapper.appendChild(box);

        const topDrivers = this.data.drivers.slice(0, 5);
        const teamCounts = {};

        const datasets = topDrivers.map((d) => {
            let cumulative = 0;
            const pointsData = gps.map((gp) => {
                const res = d.raceResults
                    ? d.raceResults.find((r) => r.grandPrix === gp)
                    : null;
                if (res) cumulative += parseFloat(res.pts) || 0;
                return cumulative;
            });

            const team = d.car;
            teamCounts[team] = (teamCounts[team] || 0) + 1;
            const baseColor = this.getTeamColor(team);
            const isSecondDriver = teamCounts[team] > 1;

            return {
                label: d.driverCode || d.driverName,
                data: pointsData,
                borderColor: baseColor,
                backgroundColor: baseColor,
                borderDash: isSecondDriver ? [5, 5] : [],
                tension: 0.2,
                fill: false,
            };
        });

        this.charts.push(
            new Chart(chartCanvas, {
                type: "line",
                data: { labels: gps, datasets },
                options: this.getChartOptions(
                    "Points Progression (Top 5 Drivers)",
                ),
            }),
        );
    }

    renderTopConstructorsChart() {
        const gps = this.getAllGrandsPrix();
        if (!gps.length || !this.data.constructors.length) return;

        const chartCanvas = this.el("canvas");
        const box = this.createChartBox(chartCanvas);
        this.contentWrapper.appendChild(box);

        const topConstructors = this.data.constructors.slice(0, 5);

        const datasets = topConstructors.map((c) => {
            let cumulative = 0;
            const pointsData = gps.map((gp) => {
                let gpSum = 0;
                this.data.drivers.forEach((d) => {
                    if (d.raceResults) {
                        const res = d.raceResults.find(
                            (r) => r.grandPrix === gp,
                        );
                        if (res && res.car === c.teamName) {
                            gpSum += parseFloat(res.pts) || 0;
                        }
                    }
                });
                cumulative += gpSum;
                return cumulative;
            });

            const color = this.getTeamColor(c.teamName);

            return {
                label: c.teamName,
                data: pointsData,
                borderColor: color,
                backgroundColor: color,
                tension: 0.2,
                fill: false,
            };
        });

        this.charts.push(
            new Chart(chartCanvas, {
                type: "line",
                data: { labels: gps, datasets },
                options: this.getChartOptions(
                    "Points Progression (Top 5 Constructors)",
                ),
            }),
        );
    }

    calculateDriverStats(driver) {
        const stats = {
            championshipPosition: 0,
            wins: 0,
            podiums: 0,
            top5: 0,
            top10: 0,
            dnfs: 0,
            points: parseFloat(driver.pts) || 0,
            races: 0,
            finished: 0,
            posSum: 0,
            bestPos: 22,
            ptsFinishes: 0,
            zeroPtsFinishes: 0,
            history: [],
            ptsHistory: [],
            singlePtsHistory: [],
            posArray: [],
            championshipPositionHistory: [],
            cars: new Set(),
            maxPtsStreak: 0,
            maxPodiumStreak: 0,
        };

        let cum = 0;
        let currentPtsStreak = 0;
        let currentPodiumStreak = 0;

        this.getAllGrandsPrix().forEach((gp) => {
            const res = driver.raceResults?.find((r) => r.grandPrix === gp);
            if (res) {
                stats.races++;
                stats.cars.add(res.car);
                const p = parseFloat(res.pts) || 0;
                cum += p;
                stats.ptsHistory.push(cum);
                stats.singlePtsHistory.push(p);

                if (p > 0) {
                    currentPtsStreak++;
                    if (currentPtsStreak > stats.maxPtsStreak)
                        stats.maxPtsStreak = currentPtsStreak;
                } else {
                    currentPtsStreak = 0;
                }

                const posNum = parseInt(res.pos, 10);
                if (isNaN(posNum)) {
                    stats.dnfs++;
                    stats.history.push("DNF");
                    stats.posArray.push(null);
                    currentPodiumStreak = 0;
                } else {
                    stats.finished++;
                    stats.posSum += posNum;
                    stats.history.push(posNum);
                    stats.posArray.push(posNum);
                    if (posNum === 1) stats.wins++;
                    if (posNum <= 3) {
                        stats.podiums++;
                        currentPodiumStreak++;
                        if (currentPodiumStreak > stats.maxPodiumStreak)
                            stats.maxPodiumStreak = currentPodiumStreak;
                    } else {
                        currentPodiumStreak = 0;
                    }
                    if (posNum <= 5) stats.top5++;
                    if (posNum <= 10) stats.top10++;
                    if (posNum < stats.bestPos) stats.bestPos = posNum;
                    if (p > 0) stats.ptsFinishes++;
                    if (p === 0) stats.zeroPtsFinishes++;
                }
            } else {
                stats.history.push("-");
                stats.ptsHistory.push(cum);
                stats.singlePtsHistory.push(0);
                stats.posArray.push(null);
                currentPtsStreak = 0;
                currentPodiumStreak = 0;
            }
        });

        const gps = this.getAllGrandsPrix();
        if (this.data && this.data.drivers) {
            gps.forEach((gp, gpIndex) => {
                const driverStandingsAtRound = this.data.drivers.map((d) => {
                    let cumulativePts = 0;
                    for (let i = 0; i <= gpIndex; i++) {
                        const roundRes = d.raceResults?.find(
                            (r) => r.grandPrix === gps[i],
                        );
                        if (roundRes) {
                            cumulativePts += parseFloat(roundRes.pts) || 0;
                        }
                    }
                    return { name: d.driverName, pts: cumulativePts };
                });

                driverStandingsAtRound.sort((a, b) => b.pts - a.pts);

                const rankIndex = driverStandingsAtRound.findIndex(
                    (d) => d.name === driver.driverName,
                );
                stats.championshipPositionHistory.push(
                    rankIndex !== -1 ? rankIndex + 1 : null,
                );
            });

            const sortedDrivers = [...this.data.drivers].sort((a, b) => {
                return (parseFloat(b.pts) || 0) - (parseFloat(a.pts) || 0);
            });
            const index = sortedDrivers.findIndex(
                (d) => d.driverName === driver.driverName,
            );
            stats.championshipPosition =
                index !== -1 ? index + 1 : driver.pos || 0;
        } else {
            stats.championshipPosition = driver.pos || 0;
            stats.championshipPositionHistory = gps.map(() => null);
        }

        const championship = this.getChampionshipInfo();
        stats.finishRate = stats.races
            ? ((stats.finished / stats.races) * 100).toFixed(1) + "%"
            : "0%";
        stats.avgPos = stats.finished
            ? (stats.posSum / stats.finished).toFixed(2)
            : "-";
        stats.best = stats.bestPos !== 999 ? stats.bestPos : "-";
        stats.ptsPerRace = stats.races
            ? (stats.points / stats.races).toFixed(2)
            : "0";
        stats.ptsPerFinish = stats.finished
            ? (stats.points / stats.finished).toFixed(2)
            : "0";
        stats.completedMaxPoints = championship.completedDriverMax;
        stats.maxSeasonPoints =
            championship.completedDriverMax + championship.remainingDriverMax;
        stats.maxRemainingPoints = championship.remainingDriverMax;
        stats.maxPointsPct = stats.completedMaxPoints
            ? ((stats.points / stats.completedMaxPoints) * 100).toFixed(1) + "%"
            : "0%";
        stats.championshipStatus = this.getDriverChampionshipStatus(driver);

        return stats;
    }

    renderDriverDashboard() {
        const select = this.el("select", { className: "selector-dropdown" });
        this.data.drivers.forEach((d, i) => {
            const opt = this.el("option", {
                value: i,
                textContent: d.driverName,
            });
            if (i === this.selectedDriverIndex) opt.selected = true;
            select.appendChild(opt);
        });

        const updateDash = () => {
            this.selectedDriverIndex = parseInt(select.value, 10);
            const driver = this.data.drivers[this.selectedDriverIndex];
            const stats = this.calculateDriverStats(driver);

            const grid = this.el(
                "div",
                { className: "stats-grid" },
                this.createStatCard("Total Points", stats.points),
                this.createStatCard(
                    "Championship Position",
                    stats.championshipPosition === 1
                        ? "1st"
                        : stats.championshipPosition === 2
                          ? "2nd"
                          : stats.championshipPosition === 3
                            ? "3rd"
                            : stats.championshipPosition + "th",
                ),
                this.createStatCard("Wins", stats.wins),
                this.createStatCard("Podiums", stats.podiums),
                this.createStatCard("Top 5s", stats.top5),
                this.createStatCard("Top 10s", stats.top10),
                this.createStatCard("Avg Finish", stats.avgPos),
                this.createStatCard(
                    "Best Finish",
                    stats.best == 1
                        ? "1st"
                        : stats.best == 2
                          ? "2nd"
                          : stats.best == 3
                            ? "3rd"
                            : isNaN(stats.best)
                              ? stats.best
                              : stats.best + "th",
                ),
                this.createStatCard("DNFs", stats.dnfs),
                this.createStatCard("Finish %", stats.finishRate),
                this.createStatCard("Pts / Race", stats.ptsPerRace),
                this.createStatCard("Pts / Finish", stats.ptsPerFinish),
                this.createStatCard("Pts Streak", stats.maxPtsStreak),
                this.createStatCard("Podium Streak", stats.maxPodiumStreak),
                this.createStatCard("Races", stats.races),
            );

            const togglePointsChart = this.el(
                "div",
                { className: "standings-sub-nav" },
                this.el("button", {
                    className: `standings-nav-btn ${this.driverPointChartMode === "cumulative" ? "active" : ""}`,
                    textContent: "Cumulative Points",
                    onClick: () => {
                        this.driverPointChartMode = "cumulative";
                        updateDash();
                    },
                }),
                this.el("button", {
                    className: `standings-nav-btn ${this.driverPointChartMode === "single" ? "active" : ""}`,
                    textContent: "Points Per Round",
                    onClick: () => {
                        this.driverPointChartMode = "single";
                        updateDash();
                    },
                }),
            );

            const chartsGrid = this.el("div", { className: "charts-grid" });
            const lineCanvas = this.el("canvas");
            const barCanvas = this.el("canvas");
            const positionCanvas = this.el("canvas");

            chartsGrid.appendChild(this.createChartBox(lineCanvas));
            chartsGrid.appendChild(this.createChartBox(barCanvas));
            chartsGrid.appendChild(this.createChartBox(positionCanvas));

            const box = this.el("div", {
                className: "stat-card",
                style: { marginTop: "20px", textAlign: "left" },
            });
            const title = this.el("div", {
                className: "stat-value",
                style: {
                    fontSize: "1.2em",
                    marginBottom: "15px",
                    textAlign: "left",
                },
                textContent: `${driver.driverName} Race Results`,
            });

            box.appendChild(title);
            const heatmap = this.createHeatmap([driver]);
            box.appendChild(heatmap);

            const dashContainer = this.el(
                "div",
                { id: "driver-dash-content" },
                grid,
                togglePointsChart,
                chartsGrid,
                box,
            );

            const existing = document.getElementById("driver-dash-content");
            if (existing) existing.replaceWith(dashContainer);
            else this.contentWrapper.appendChild(dashContainer);

            this.destroyCharts();

            const gps = this.getAllGrandsPrix();
            const color = this.getTeamColor(
                Array.from(stats.cars)[0] || driver.car,
            );

            const avgVal = parseFloat(stats.ptsPerRace);

            if (this.driverPointChartMode === "cumulative") {
                const cumAvgLineData = gps.map((_, idx) => (idx + 1) * avgVal);

                this.charts.push(
                    new Chart(lineCanvas, {
                        type: "line",
                        data: {
                            labels: gps,
                            datasets: [
                                {
                                    label: "Cumulative Points",
                                    data: stats.ptsHistory,
                                    borderColor: color,
                                    backgroundColor: color,
                                    tension: 0.2,
                                    fill: false,
                                },
                                {
                                    label: `Avg Trajectory (${avgVal}/race)`,
                                    data: cumAvgLineData,
                                    borderColor: "#ED1131",
                                    borderWidth: 2,
                                    borderDash: [5, 5],
                                    pointRadius: 0,
                                    fill: false,
                                },
                            ],
                        },
                        options: this.getChartOptions(
                            "Cumulative Points Progression",
                        ),
                    }),
                );
            } else {
                const avgLineData = gps.map(() => avgVal);

                this.charts.push(
                    new Chart(lineCanvas, {
                        type: "bar",
                        data: {
                            labels: gps,
                            datasets: [
                                {
                                    type: "bar",
                                    label: "Points Scored",
                                    data: stats.singlePtsHistory,
                                    backgroundColor: color,
                                },
                                {
                                    type: "line",
                                    label: `Avg Pts/Race (${avgVal})`,
                                    data: avgLineData,
                                    borderColor: "#ED1131",
                                    borderWidth: 2,
                                    borderDash: [5, 5],
                                    pointRadius: 0,
                                    fill: false,
                                },
                            ],
                        },
                        options: this.getChartOptions(
                            "Points Per Round & Average",
                        ),
                    }),
                );
            }

            const posCounts = Array(22).fill(0);
            let dnfCount = 0;

            if (stats.history && Array.isArray(stats.history)) {
                stats.history.forEach((p) => {
                    if (typeof p === "number") {
                        if (p >= 1 && p <= 22) {
                            posCounts[p - 1]++;
                        }
                    } else if (p === "DNF" || p === null || p === undefined) {
                        dnfCount++;
                    }
                });
            } else {
                dnfCount = stats.dnfs || 0;
            }

            const barLabels = [
                "1st",
                "2nd",
                "3rd",
                "4th",
                "5th",
                "6th",
                "7th",
                "8th",
                "9th",
                "10th",
                "11th",
                "12th",
                "13th",
                "14th",
                "15th",
                "16th",
                "17th",
                "18th",
                "19th",
                "20th",
                "21st",
                "22nd",
                "DNF",
            ];
            const barData = [...posCounts, dnfCount];

            const avgPosNum = parseFloat(stats.avgPos);

            const posChartOpts = this.getChartOptions(
                `Position Distribution (Avg Finish: ${stats.avgPos})`,
            );
            posChartOpts.scales.y.ticks.precision = 0;
            posChartOpts.scales.y.ticks.stepSize = 1;

            const avgPosLinePlugin = {
                id: "avgPosLine",
                afterDraw: (chart) => {
                    if (isNaN(avgPosNum) || avgPosNum <= 0) return;

                    const xAxis = chart.scales.x;
                    const yAxis = chart.scales.y;
                    if (!xAxis || !yAxis) return;

                    let targetIdx = avgPosNum - 1;
                    if (targetIdx > 21) targetIdx = 21;

                    const lowIdx = Math.floor(targetIdx);
                    const highIdx = Math.ceil(targetIdx);
                    const frac = targetIdx - lowIdx;

                    const p1 = xAxis.getPixelForValue(
                        Math.min(Math.max(lowIdx, 0), 21),
                    );
                    const p2 = xAxis.getPixelForValue(
                        Math.min(Math.max(highIdx, 0), 21),
                    );
                    const xPixel = p1 + (p2 - p1) * frac;

                    const ctx = chart.ctx;
                    ctx.save();

                    ctx.beginPath();
                    ctx.setLineDash([5, 5]);
                    ctx.strokeStyle = "#ED1131";
                    ctx.lineWidth = 2;
                    ctx.moveTo(xPixel, yAxis.top);
                    ctx.lineTo(xPixel, yAxis.bottom);
                    ctx.stroke();

                    ctx.fillStyle = "#ED1131";
                    ctx.font = "bold 11px sans-serif";
                    ctx.textAlign = "center";
                    ctx.fillText(`Avg: ${avgPosNum}`, xPixel, yAxis.top - 6);

                    ctx.restore();
                },
            };

            this.charts.push(
                new Chart(barCanvas, {
                    type: "bar",
                    data: {
                        labels: barLabels,
                        datasets: [
                            {
                                label: "Finish Positions",
                                data: barData,
                                backgroundColor: color,
                            },
                        ],
                    },
                    options: posChartOpts,
                    plugins: [avgPosLinePlugin],
                }),
            );

            const championshipPosHistory =
                stats.championshipPositionHistory || gps.map(() => null);

            const positionChartOpts = this.getChartOptions(
                "Championship Position Progression",
            );
            positionChartOpts.scales.y = {
                ...positionChartOpts.scales.y,
                reverse: true,
                ticks: {
                    precision: 0,
                    stepSize: 1,
                },
            };

            this.charts.push(
                new Chart(positionCanvas, {
                    type: "line",
                    data: {
                        labels: gps,
                        datasets: [
                            {
                                label: "Championship Position",
                                data: championshipPosHistory,
                                borderColor: color,
                                backgroundColor: color,
                                tension: 0.2,
                                fill: false,
                            },
                        ],
                    },
                    options: positionChartOpts,
                }),
            );
        };

        select.addEventListener("change", updateDash);
        this.contentWrapper.appendChild(
            this.el(
                "div",
                { className: "selector-container" },
                this.el("span", { textContent: "Select Driver:" }),
                select,
            ),
        );
        updateDash();
    }

    calculateTeamStats(teamName) {
        const stats = {
            championshipPosition: 0,
            wins: 0,
            podiums: 0,
            top5: 0,
            top10: 0,
            dnfs: 0,
            points: 0,
            races: 0,
            ptsHistory: [],
            singlePtsHistory: [],
            championshipPositionHistory: [],
            drivers: {},
            totalPosSum: 0,
            totalFinishes: 0,
            best: Infinity,
        };
        const gps = this.getAllGrandsPrix();
        let cum = 0;

        gps.forEach((gp) => {
            let gpPoints = 0;
            let participated = false;
            this.data.drivers.forEach((d) => {
                if (d.raceResults) {
                    const res = d.raceResults.find((r) => r.grandPrix === gp);
                    if (res && res.car === teamName) {
                        participated = true;
                        const p = parseFloat(res.pts) || 0;
                        gpPoints += p;
                        stats.points += p;
                        stats.drivers[d.driverName] =
                            (stats.drivers[d.driverName] || 0) + p;

                        const posNum = parseInt(res.pos, 10);
                        if (isNaN(posNum)) {
                            stats.dnfs++;
                        } else {
                            stats.totalFinishes++;
                            stats.totalPosSum += posNum;
                            if (posNum < stats.best) stats.best = posNum;
                            if (posNum === 1) stats.wins++;
                            if (posNum <= 3) stats.podiums++;
                            if (posNum <= 5) stats.top5++;
                            if (posNum <= 10) stats.top10++;
                        }
                    }
                }
            });
            if (participated) stats.races++;
            cum += gpPoints;
            stats.ptsHistory.push(cum);
            stats.singlePtsHistory.push(gpPoints);
        });

        if (this.data && this.data.constructors) {
            gps.forEach((gp, gpIndex) => {
                const constructorStandingsAtRound = this.data.constructors.map(
                    (c) => {
                        let cumulativePts = 0;
                        for (let i = 0; i <= gpIndex; i++) {
                            let roundPts = 0;
                            this.data.drivers.forEach((d) => {
                                if (d.raceResults) {
                                    const roundRes = d.raceResults.find(
                                        (r) => r.grandPrix === gps[i],
                                    );
                                    if (
                                        roundRes &&
                                        roundRes.car === c.teamName
                                    ) {
                                        roundPts +=
                                            parseFloat(roundRes.pts) || 0;
                                    }
                                }
                            });
                            cumulativePts += roundPts;
                        }
                        return { name: c.teamName, pts: cumulativePts };
                    },
                );

                constructorStandingsAtRound.sort((a, b) => b.pts - a.pts);

                const rankIndex = constructorStandingsAtRound.findIndex(
                    (c) => c.name === teamName,
                );
                stats.championshipPositionHistory.push(
                    rankIndex !== -1 ? rankIndex + 1 : null,
                );
            });
        } else {
            stats.championshipPositionHistory = gps.map(() => null);
        }

        stats.best =
            stats.best === Infinity
                ? "-"
                : stats.best === 1
                  ? "1st"
                  : stats.best === 2
                    ? "2nd"
                    : stats.best === 3
                      ? "3rd"
                      : isNaN(stats.best)
                        ? "-"
                        : stats.best + "th";

        stats.ptsPerRace = stats.races
            ? (stats.points / stats.races).toFixed(2)
            : "0";
        stats.avgFinish = stats.totalFinishes
            ? (stats.totalPosSum / stats.totalFinishes).toFixed(2)
            : "-";

        const championship = this.getChampionshipInfo();
        const constructor = this.data.constructors.find(
            (c) => c.teamName === teamName,
        );
        if (constructor) {
            if (!isNaN(parseFloat(constructor.pts)))
                stats.points = parseFloat(constructor.pts);

            if (this.data.constructors) {
                const sortedConstructors = [...this.data.constructors].sort(
                    (a, b) => {
                        return (
                            (parseFloat(b.pts) || 0) - (parseFloat(a.pts) || 0)
                        );
                    },
                );
                const index = sortedConstructors.findIndex(
                    (c) => c.teamName === teamName,
                );
                stats.championshipPosition =
                    index !== -1 ? index + 1 : constructor.pos || 0;
            } else {
                stats.championshipPosition = constructor.pos || 0;
            }
        }

        stats.completedMaxPoints = championship.completedConstructorMax;
        stats.maxSeasonPoints =
            championship.completedConstructorMax +
            championship.remainingConstructorMax;
        stats.maxRemainingPoints = championship.remainingConstructorMax;
        stats.maxPointsPct = stats.completedMaxPoints
            ? ((stats.points / stats.completedMaxPoints) * 100).toFixed(1) + "%"
            : "0%";
        stats.championshipStatus = this.getConstructorChampionshipStatus(
            this.data.constructors.find((c) => c.teamName === teamName) || {
                teamName,
                pts: stats.points,
            },
        );

        return stats;
    }

    createTeammateComparison(teamDrivers, teamName) {
        const container = this.el("div");

        if (!teamDrivers || teamDrivers.length === 0) {
            container.appendChild(
                this.el("div", {
                    textContent: "No drivers available for this team.",
                    style: { color: this.textColor, padding: "10px" },
                }),
            );
            return container;
        }

        const gps = this.getAllGrandsPrix();

        const getTeamFilteredStats = (driverObj) => {
            const rawStats = this.calculateDriverStats(driverObj);
            const results = driverObj.raceResults || driverObj.results || [];

            if (
                results.length === 0 &&
                !driverObj.history &&
                !driverObj.posArray
            ) {
                return rawStats;
            }

            const filteredHistory = [];
            const filteredSinglePts = [];
            const filteredPosArray = [];
            let runningPts = 0;
            let pointsSum = 0;
            let wins = 0;
            let podiums = 0;
            let top5 = 0;
            let top10 = 0;
            let bestPos = 999;
            let dnfs = 0;
            let finishedCount = 0;
            let posSum = 0;
            let races = 0;
            const ptsHistory = [];
            const singlePtsHistory = [];

            gps.forEach((gp, idx) => {
                const res = results.find(
                    (r) =>
                        r.grandPrix === gp ||
                        r.round === idx + 1 ||
                        r.gp === gp,
                );
                const teamForGp = res
                    ? res.team || res.constructorName || res.car
                    : null;
                const isThisTeam = teamForGp
                    ? teamForGp.toLowerCase() === teamName.toLowerCase()
                    : true;

                if (isThisTeam && res) {
                    const pos =
                        res.position !== undefined
                            ? res.position
                            : rawStats.posArray
                              ? rawStats.posArray[idx]
                              : null;
                    const pts =
                        res.points !== undefined
                            ? Number(res.points)
                            : rawStats.singlePtsHistory
                              ? rawStats.singlePtsHistory[idx]
                              : 0;

                    filteredPosArray.push(pos);
                    filteredHistory.push(
                        pos === null || pos === undefined ? "DNF" : pos,
                    );
                    singlePtsHistory.push(pts);
                    runningPts += pts;
                    ptsHistory.push(runningPts);

                    pointsSum += pts;
                    if (pos === 1) wins++;
                    if (pos >= 1 && pos <= 3) podiums++;
                    if (pos >= 1 && pos <= 5) top5++;
                    if (pos >= 1 && pos <= 10) top10++;

                    if (pos > 0 && pos < bestPos) bestPos = pos;
                    races++;

                    if (
                        pos === null ||
                        pos === undefined ||
                        pos === "DNF" ||
                        pos === "Ret"
                    ) {
                        dnfs++;
                    } else {
                        finishedCount++;
                        posSum += Number(pos);
                    }
                } else {
                    filteredPosArray.push(null);
                    filteredHistory.push(null);
                    singlePtsHistory.push(0);
                    ptsHistory.push(runningPts);
                }
            });

            const validRacesCount = finishedCount;
            const avgPos =
                validRacesCount > 0
                    ? (posSum / validRacesCount).toFixed(2)
                    : "N/A";
            const racesCount = filteredPosArray.filter(
                (p) => p !== null,
            ).length;
            const ptsPerRace =
                racesCount > 0 ? (pointsSum / racesCount).toFixed(2) : "0.00";

            return {
                ...rawStats,
                points: pointsSum,
                wins,
                podiums,
                top5,
                top10,
                best: bestPos !== 999 ? bestPos : "DNF",
                dnfs,
                races: racesCount,
                avgPos,
                ptsPerRace,
                ptsHistory,
                races,
                singlePtsHistory,
                posArray: filteredPosArray,
                history: filteredHistory,
            };
        };

        const driverStatsList = teamDrivers
            .map((d) => {
                const name =
                    typeof d === "object" && d !== null
                        ? d.driverName || d.name || String(d)
                        : String(d);
                return {
                    driver: d,
                    name: name,
                    stats: getTeamFilteredStats(d),
                };
            })
            .sort((a, b) => (b.stats.points || 0) - (a.stats.points || 0));

        const namesString = driverStatsList.map((d) => d.name).join(" vs ");
        const titleText =
            driverStatsList.length > 1
                ? `Team Drivers Comparison (${teamName}): ${namesString}`
                : `Team Driver Overview (${teamName}): ${namesString}`;

        const title = this.el("div", {
            className: "section-title",
            style: { fontSize: "1.1rem", marginBottom: "15px" },
            textContent: titleText,
        });
        container.appendChild(title);

        const grid = this.el("div", {
            style: { marginBottom: "20px", overflowX: "auto" },
        });

        const createStatRow = (label, getValueFn, lowerIsBetter = false) => {
            const rowEl = this.el("div", {
                className: "compare-grid",
                style: {
                    display: "grid",
                    gridTemplateColumns: `150px repeat(${driverStatsList.length}, 1fr)`,
                    gap: "10px",
                    alignItems: "center",
                    marginBottom: "8px",
                },
            });

            rowEl.appendChild(
                this.el("div", {
                    className: "compare-label",
                    textContent: label,
                    style: { fontWeight: "bold" },
                }),
            );

            const values = driverStatsList.map((item) =>
                getValueFn(item.stats, item.driver),
            );
            const numericValues = values
                .map((v) => parseFloat(v))
                .filter((v) => !isNaN(v));
            let bestVal = null;
            if (numericValues.length > 0) {
                bestVal = lowerIsBetter
                    ? Math.min(...numericValues)
                    : Math.max(...numericValues);
            }

            driverStatsList.forEach((item, idx) => {
                const val = values[idx];
                const num = parseFloat(val);
                let color = this.textColor;

                if (
                    bestVal !== null &&
                    !isNaN(num) &&
                    num === bestVal &&
                    numericValues.filter((v) => v === bestVal).length === 1
                ) {
                    color = "#00E676";
                } else if (
                    numericValues.length > 1 &&
                    !isNaN(num) &&
                    num !== bestVal
                ) {
                    color = "#ED1131";
                }

                rowEl.appendChild(
                    this.el("div", {
                        className: "compare-val",
                        style: { color: color, textAlign: "center" },
                        textContent: val,
                    }),
                );
            });

            return rowEl;
        };

        grid.appendChild(createStatRow("Total Points", (s) => s.points));
        grid.appendChild(
            createStatRow(
                "Championship Position",
                (s) =>
                    s.championshipPosition === 1
                        ? "1st"
                        : s.championshipPosition === 2
                          ? "2nd"
                          : s.championshipPosition === 3
                            ? "3rd"
                            : s.championshipPosition + "th",
                true,
            ),
        );
        grid.appendChild(createStatRow("Wins", (s) => s.wins));
        grid.appendChild(createStatRow("Podiums", (s) => s.podiums));
        grid.appendChild(createStatRow("Top 5s", (s) => s.top5));
        grid.appendChild(createStatRow("Top 10s", (s) => s.top10));
        grid.appendChild(
            createStatRow(
                "Best Finish",
                (s) =>
                    s.best === 1
                        ? "1st"
                        : s.best === 2
                          ? "2nd"
                          : s.best === 3
                            ? "3rd"
                            : isNaN(s.best)
                              ? s.best
                              : s.best + "th",
                true,
            ),
        );
        grid.appendChild(
            createStatRow(
                "Avg Finish Position",
                (s) => s.avgPos || "N/A",
                true,
            ),
        );
        grid.appendChild(createStatRow("DNFs", (s) => s.dnfs, true));
        grid.appendChild(createStatRow("Pts / Race", (s) => s.ptsPerRace));
        grid.appendChild(createStatRow("Pts / Finish", (s) => s.ptsPerFinish));
        grid.appendChild(createStatRow("Races", (s) => s.races));

        container.appendChild(grid);

        let chartMode = "cumulative";

        const navContainer = this.el("div", {
            className: "standings-sub-nav",
            style: { marginBottom: "15px" },
        });

        const btnCumulative = this.el("button", {
            className: `standings-nav-btn ${chartMode === "cumulative" ? "active" : ""}`,
            textContent: "Cumulative Points",
            onClick: () => {
                chartMode = "cumulative";
                updateSubChart();
            },
        });
        navContainer.appendChild(btnCumulative);

        const btnSingle = this.el("button", {
            className: `standings-nav-btn ${chartMode === "single" ? "active" : ""}`,
            textContent: "Points Per Round",
            onClick: () => {
                chartMode = "single";
                updateSubChart();
            },
        });
        navContainer.appendChild(btnSingle);

        let btnGap = null;
        if (driverStatsList.length >= 2) {
            btnGap = this.el("button", {
                className: `standings-nav-btn ${chartMode === "gap" ? "active" : ""}`,
                textContent: "Points Gap (H2H)",
                onClick: () => {
                    chartMode = "gap";
                    updateSubChart();
                },
            });
            navContainer.appendChild(btnGap);
        }

        container.appendChild(navContainer);

        const lineCanvas = this.el("canvas");
        const chartBox = this.createChartBox(lineCanvas);
        container.appendChild(chartBox);

        const getDriverColor = (idx) => {
            let baseColor = this.getTeamColor
                ? this.getTeamColor(teamName)
                : "#00b4d8";
            if (baseColor && baseColor[0] === "#") {
                let num = parseInt(baseColor.slice(1), 16);
                let shift = idx * 60;
                let r = Math.min(255, Math.max(0, (num >> 16) + shift));
                let g = Math.min(
                    255,
                    Math.max(0, ((num >> 8) & 0x0ff) + shift / 2),
                );
                let b = Math.min(255, Math.max(0, (num & 0x0000ff) + shift));
                return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
            }
            const fallbackColors = ["#00b4d8", "#ffb703", "#7209b7", "#4cc9f0"];
            return fallbackColors[idx % fallbackColors.length];
        };

        const updateSubChart = () => {
            btnCumulative.className = `standings-nav-btn ${chartMode === "cumulative" ? "active" : ""}`;
            btnSingle.className = `standings-nav-btn ${chartMode === "single" ? "active" : ""}`;
            if (btnGap) {
                btnGap.className = `standings-nav-btn ${chartMode === "gap" ? "active" : ""}`;
            }

            const prevChart =
                typeof Chart !== "undefined" && Chart.getChart
                    ? Chart.getChart(lineCanvas)
                    : null;
            if (prevChart) prevChart.destroy();

            if (chartMode === "cumulative" || chartMode === "single") {
                const datasets = driverStatsList.map((item, idx) => {
                    const col = getDriverColor(idx);
                    return {
                        label: item.name,
                        data:
                            chartMode === "cumulative"
                                ? item.stats.ptsHistory
                                : item.stats.singlePtsHistory,
                        borderColor: col,
                        backgroundColor: col,
                        tension: 0.2,
                        fill: false,
                        borderDash: idx > 0 ? [5, 5] : [],
                    };
                });

                const chart = new Chart(lineCanvas, {
                    type: chartMode === "cumulative" ? "line" : "bar",
                    data: { labels: gps, datasets },
                    options: this.getChartOptions(
                        chartMode === "cumulative"
                            ? "Driver Points Comparison"
                            : "Driver Points Per Round Comparison",
                    ),
                });
                this.charts.push(chart);
            } else if (chartMode === "gap" && driverStatsList.length >= 2) {
                const st1 = driverStatsList[0].stats;
                const baselineColor = getDriverColor(0);

                const datasets = [
                    {
                        label: `${driverStatsList[0].name} (Baseline)`,
                        data: new Array(gps.length).fill(0),
                        borderColor: baselineColor,
                        backgroundColor: baselineColor,
                        borderWidth: 2,
                        pointRadius: 0,
                        fill: false,
                    },
                ];

                for (let i = 1; i < driverStatsList.length; i++) {
                    const stCurr = driverStatsList[i].stats;
                    const gapData = st1.ptsHistory.map((val1, idx) => {
                        const valCurr = stCurr.ptsHistory[idx] || 0;
                        return Number((valCurr - val1).toFixed(2));
                    });
                    const colCurr = getDriverColor(i);

                    datasets.push({
                        label: `${driverStatsList[i].name} vs ${driverStatsList[0].name} (Gap)`,
                        data: gapData,
                        borderColor: colCurr,
                        backgroundColor: colCurr,
                        borderWidth: 2,
                        tension: 0.2,
                        fill: false,
                        borderDash: [5, 5],
                    });
                }

                const backgroundZonesPlugin = {
                    id: "backgroundZonesPlugin",
                    beforeDraw(chart) {
                        const {
                            ctx,
                            chartArea: { top, bottom, left, right },
                            scales: { y },
                        } = chart;
                        const zeroY = y.getPixelForValue(0);

                        ctx.save();
                        ctx.fillStyle = "rgba(237, 17, 49, 0.3)";
                        ctx.fillRect(
                            left,
                            top,
                            right - left,
                            Math.max(0, zeroY - top),
                        );

                        ctx.fillStyle = "rgba(0, 230, 118, 0.3)";
                        ctx.fillRect(
                            left,
                            Math.min(bottom, zeroY),
                            right - left,
                            Math.max(0, bottom - zeroY),
                        );
                        ctx.restore();
                    },
                };

                const chart = new Chart(lineCanvas, {
                    type: "line",
                    data: { labels: gps, datasets },
                    options: {
                        ...this.getChartOptions(
                            `Points Gap relative to ${driverStatsList[0].name}`,
                        ),
                        scales: {
                            ...this.getChartOptions("").scales,
                            y: {
                                ...this.getChartOptions("").scales?.y,
                                grid: {
                                    color: (context) =>
                                        context.tick.value === 0
                                            ? "rgba(255, 255, 255, 0.4)"
                                            : "rgba(255, 255, 255, 0.1)",
                                },
                            },
                        },
                    },
                    plugins: [backgroundZonesPlugin],
                });
                this.charts.push(chart);
            }
        };

        requestAnimationFrame(() => {
            updateSubChart();
        });

        const heatmapTitle = this.el("div", {
            className: "stat-value",
            style: {
                fontSize: "1.2em",
                marginTop: "25px",
                marginBottom: "15px",
                textAlign: "left",
            },
            textContent: `${namesString} Race Results`,
        });
        container.appendChild(heatmapTitle);

        const originalDriversArray = driverStatsList.map((item) => item.driver);
        const heatmapComponent = this.createHeatmap(
            originalDriversArray,
            teamName,
        );
        if (heatmapComponent) {
            container.appendChild(heatmapComponent);
        }

        return container;
    }

    renderTeamDashboard() {
        const select = this.el("select", { className: "selector-dropdown" });
        this.data.constructors.forEach((c) => {
            const opt = this.el("option", {
                value: c.teamName,
                textContent: c.teamName,
            });
            if (c.teamName === this.selectedTeamName) opt.selected = true;
            select.appendChild(opt);
        });

        const updateDash = () => {
            this.selectedTeamName = select.value;
            const teamName = this.selectedTeamName;
            const stats = this.calculateTeamStats(teamName);
            const teamDrivers = this.data.drivers.filter((d) =>
                d.raceResults?.some((r) => r.car === teamName),
            );

            if (!this.teamChartMode) this.teamChartMode = "points";

            const togglePointsChart = this.el(
                "div",
                { className: "standings-sub-nav" },
                this.el("button", {
                    className: `standings-nav-btn ${this.teamChartMode === "points" ? "active" : ""}`,
                    textContent: "Points Chart",
                    onClick: () => {
                        this.teamChartMode = "points";
                        updateDash();
                    },
                }),
                this.el("button", {
                    className: `standings-nav-btn ${this.teamChartMode === "position" ? "active" : ""}`,
                    textContent: "Position History",
                    onClick: () => {
                        this.teamChartMode = "position";
                        updateDash();
                    },
                }),
            );

            let togglePointsSubNav = null;
            if (this.teamChartMode === "points") {
                togglePointsSubNav = this.el(
                    "div",
                    {
                        className: "standings-sub-nav",
                        style: { marginTop: "8px" },
                    },
                    this.el("button", {
                        className: `standings-nav-btn ${this.teamPointChartMode === "cumulative" ? "active" : ""}`,
                        textContent: "Cumulative Points",
                        onClick: () => {
                            this.teamPointChartMode = "cumulative";
                            updateDash();
                        },
                    }),
                    this.el("button", {
                        className: `standings-nav-btn ${this.teamPointChartMode === "single" ? "active" : ""}`,
                        textContent: "Points Per Round",
                        onClick: () => {
                            this.teamPointChartMode = "single";
                            updateDash();
                        },
                    }),
                );
            }

            const grid = this.el(
                "div",
                { className: "stats-grid" },
                this.createStatCard("Total Points", stats.points),
                this.createStatCard(
                    "Championship Position",
                    stats.championshipPosition === 1
                        ? "1st"
                        : stats.championshipPosition === 2
                          ? "2nd"
                          : stats.championshipPosition === 3
                            ? "3rd"
                            : stats.championshipPosition + "th",
                ),
                this.createStatCard("Wins", stats.wins),
                this.createStatCard("Podiums", stats.podiums),
                this.createStatCard("Top 10s", stats.top10),
                this.createStatCard("Driver DNFs", stats.dnfs),
                this.createStatCard("Pts / Race", stats.ptsPerRace),
                this.createStatCard("Avg Driver Finish", stats.avgFinish),
            );

            const chartsGrid = this.el("div", { className: "charts-grid" });
            const lineCanvas = this.el("canvas");

            const depBox = this.el("div", { className: "chart-box" });
            depBox.style.display = "flex";
            depBox.style.flexDirection = "column";
            depBox.style.height = "100%";
            depBox.style.minHeight = "0";
            depBox.style.boxSizing = "border-box";
            depBox.style.overflow = "hidden";

            const cardTitle = document.createElement("h4");
            cardTitle.textContent = "Driver Points Dependency";
            cardTitle.style.color = this.textColor;
            cardTitle.style.margin = "0 0 12px 0";
            cardTitle.style.fontSize = "1.1rem";
            cardTitle.style.fontWeight = "600";
            cardTitle.style.textAlign = "center";
            depBox.appendChild(cardTitle);

            if (!this.depViewMode) this.depViewMode = "pie";

            const depNav = document.createElement("div");
            depNav.className = "standings-sub-nav";
            depNav.style.margin = "0 0 10px 0";
            depNav.style.padding = "0";
            depNav.style.flexShrink = "0";

            depBox.appendChild(depNav);

            const contentSplitter = document.createElement("div");
            contentSplitter.style.display = "flex";
            contentSplitter.style.flex = "1";
            contentSplitter.style.minHeight = "0";
            contentSplitter.style.gap = "16px";
            contentSplitter.style.alignItems = "center";

            const depPercDiv = this.el("div", {
                className: "dependency-stats-container",
            });
            depPercDiv.style.flex = "1";
            depPercDiv.style.minWidth = "0";
            depPercDiv.style.display = "flex";
            depPercDiv.style.flexDirection = "column";
            depPercDiv.style.justifyContent = "center";
            depPercDiv.style.padding = "0";
            depPercDiv.style.boxSizing = "border-box";

            const canvasWrapper = document.createElement("div");
            canvasWrapper.style.position = "relative";
            canvasWrapper.style.flex = "1";
            canvasWrapper.style.width = "100%";
            canvasWrapper.style.height = "100%";
            canvasWrapper.style.minHeight = "0";
            canvasWrapper.style.minWidth = "0";

            const dynamicChartCanvas = this.el("canvas");
            dynamicChartCanvas.style.position = "absolute";
            dynamicChartCanvas.style.left = "0";
            dynamicChartCanvas.style.top = "0";
            dynamicChartCanvas.style.width = "100%";
            dynamicChartCanvas.style.height = "100%";

            canvasWrapper.appendChild(dynamicChartCanvas);

            contentSplitter.appendChild(depPercDiv);
            contentSplitter.appendChild(canvasWrapper);
            depBox.appendChild(contentSplitter);

            chartsGrid.appendChild(this.createChartBox(lineCanvas));
            chartsGrid.appendChild(depBox);
            chartsGrid.firstChild.style.gridColumn = "1 / -1";
            chartsGrid.lastChild.style.gridColumn = "1 / -1";
            chartsGrid.lastChild.style.minHeight = "300px";

            const box = this.el("div", {
                className: "stat-card",
                style: { marginTop: "20px", textAlign: "left" },
            });

            const teammateComp = this.createTeammateComparison(
                teamDrivers,
                teamName,
            );

            box.appendChild(teammateComp);

            const dashChildren = [grid, togglePointsChart];
            if (togglePointsSubNav) dashChildren.push(togglePointsSubNav);
            dashChildren.push(chartsGrid, box);

            const dashContainer = this.el(
                "div",
                { id: "team-dash-content" },
                ...dashChildren,
            );
            const existing = document.getElementById("team-dash-content");
            if (existing) existing.replaceWith(dashContainer);
            else this.contentWrapper.appendChild(dashContainer);

            this.destroyCharts();

            const gps = this.getAllGrandsPrix();
            const color = this.getTeamColor(teamName);
            const avgVal = parseFloat(stats.ptsPerRace);

            if (this.teamChartMode === "position") {
                const numTeams = this.data.constructors
                    ? this.data.constructors.length
                    : 10;
                this.charts.push(
                    new Chart(lineCanvas, {
                        type: "line",
                        data: {
                            labels: gps,
                            datasets: [
                                {
                                    label: `${teamName} Position`,
                                    data: stats.championshipPositionHistory,
                                    borderColor: color,
                                    backgroundColor: color,
                                    tension: 0.2,
                                    fill: false,
                                },
                            ],
                        },
                        options: {
                            ...this.getChartOptions(
                                "Championship Position Progression",
                            ),
                            scales: {
                                y: {
                                    reverse: true,
                                    min: 1,
                                    max: numTeams,
                                    ticks: {
                                        stepSize: 1,
                                        color: this.textColor,
                                    },
                                    grid: { color: this.gridColor },
                                },
                                x: {
                                    ticks: { color: this.textColor },
                                    grid: { color: this.gridColor },
                                },
                            },
                        },
                    }),
                );
            } else if (this.teamPointChartMode === "cumulative") {
                const cumAvgLineData = gps.map((_, idx) => (idx + 1) * avgVal);

                this.charts.push(
                    new Chart(lineCanvas, {
                        type: "line",
                        data: {
                            labels: gps,
                            datasets: [
                                {
                                    label: `${teamName} Points`,
                                    data: stats.ptsHistory,
                                    borderColor: color,
                                    backgroundColor: color,
                                    tension: 0.2,
                                    fill: false,
                                },
                                {
                                    label: `Avg Trajectory (${avgVal}/race)`,
                                    data: cumAvgLineData,
                                    borderColor: "#ED1131",
                                    borderWidth: 2,
                                    borderDash: [5, 5],
                                    pointRadius: 0,
                                    fill: false,
                                },
                            ],
                        },
                        options: this.getChartOptions(
                            "Cumulative Points Progression",
                        ),
                    }),
                );
            } else {
                const avgLineData = gps.map(() => avgVal);

                this.charts.push(
                    new Chart(lineCanvas, {
                        type: "bar",
                        data: {
                            labels: gps,
                            datasets: [
                                {
                                    type: "bar",
                                    label: "Points Scored",
                                    data: stats.singlePtsHistory,
                                    backgroundColor: color,
                                },
                                {
                                    type: "line",
                                    label: `Avg Pts/Race (${avgVal})`,
                                    data: avgLineData,
                                    borderColor: "#ED1131",
                                    borderWidth: 2,
                                    borderDash: [5, 5],
                                    pointRadius: 0,
                                    fill: false,
                                },
                            ],
                        },
                        options: this.getChartOptions(
                            "Points Per Round & Average",
                        ),
                    }),
                );
            }

            const driverNames = Object.keys(stats.drivers);
            const driverPts = Object.values(stats.drivers);
            const driverShades = this.getDriverShades(
                color,
                driverNames.length,
            );

            const driverPcts = driverPts.map((p) =>
                stats.points > 0 ? ((p / stats.points) * 100).toFixed(1) : 0,
            );

            const maxPtsIndex = driverPts.indexOf(Math.max(...driverPts));

            const depList = document.createElement("div");
            depList.style.display = "flex";
            depList.style.flexDirection = "column";
            depList.style.gap = "10px";

            driverNames.forEach((name, index) => {
                const isTopDriver = index === maxPtsIndex;

                const depItem = document.createElement("div");
                depItem.style.display = "flex";
                depItem.style.flexDirection = "column";
                depItem.style.gap = "4px";

                const headerRow = document.createElement("div");
                headerRow.style.display = "flex";
                headerRow.style.justifyContent = "space-between";
                headerRow.style.alignItems = "center";

                const nameSpan = document.createElement("span");
                nameSpan.textContent = name;
                nameSpan.style.color = this.textColor;

                if (isTopDriver) {
                    nameSpan.style.fontWeight = "900";
                    nameSpan.style.fontSize = "1.05rem";
                    nameSpan.style.textShadow = `0 0 8px ${driverShades[index]}88`;
                } else {
                    nameSpan.style.fontWeight = "400";
                }

                const valSpan = document.createElement("span");
                valSpan.textContent = `${driverPcts[index]}% (${driverPts[index]} pts)`;
                valSpan.style.color = this.textColor;
                valSpan.style.fontWeight = isTopDriver ? "900" : "600";
                if (isTopDriver) {
                    valSpan.style.fontSize = "1.05rem";
                }

                headerRow.appendChild(nameSpan);
                headerRow.appendChild(valSpan);

                const progressBarBg = document.createElement("div");
                progressBarBg.style.width = "100%";
                progressBarBg.style.height = "8px";
                progressBarBg.style.backgroundColor =
                    "rgba(255, 255, 255, 0.1)";
                progressBarBg.style.borderRadius = "4px";
                progressBarBg.style.overflow = "hidden";

                const progressBarFill = document.createElement("div");
                progressBarFill.style.width = `${driverPcts[index]}%`;
                progressBarFill.style.height = "100%";
                progressBarFill.style.backgroundColor = driverShades[index];
                progressBarFill.style.borderRadius = "4px";
                progressBarFill.style.transition = "width 0.4s ease";

                progressBarBg.appendChild(progressBarFill);
                depItem.appendChild(headerRow);
                depItem.appendChild(progressBarBg);
                depList.appendChild(depItem);
            });

            depPercDiv.appendChild(depList);

            this.charts.push(
                new Chart(dynamicChartCanvas, {
                    type: "doughnut",
                    data: {
                        labels: driverNames,
                        datasets: [
                            {
                                data: driverPts,
                                backgroundColor: driverShades,
                                borderColor: this.cardBg,
                                borderWidth: 2,
                            },
                        ],
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: { labels: { color: this.textColor } },
                            title: {
                                display: true,
                                text: "Points Distribution (points)",
                                color: this.textColor,
                            },
                            zoom: false,
                        },
                    },
                }),
            );
        };

        select.addEventListener("change", updateDash);
        this.contentWrapper.appendChild(
            this.el(
                "div",
                { className: "selector-container" },
                this.el("span", { textContent: "Select Team:" }),
                select,
            ),
        );
        if (this.data.constructors.length) updateDash();
    }

    renderCompareDriversView() {
        if (!this.data || !this.data.drivers) return;

        const s1 = this.el("select", { className: "selector-dropdown" });
        const s2 = this.el("select", { className: "selector-dropdown" });

        this.data.drivers.forEach((d, i) => {
            const opt1 = this.el("option", {
                value: i,
                textContent: d.driverName,
            });
            const opt2 = this.el("option", {
                value: i,
                textContent: d.driverName,
            });
            if (i === this.selectedCompare1Index) opt1.selected = true;
            if (
                i ===
                (this.selectedCompare2Index < this.data.drivers.length
                    ? this.selectedCompare2Index
                    : 1)
            )
                opt2.selected = true;
            s1.appendChild(opt1);
            s2.appendChild(opt2);
        });

        const compareDriverContainer = this.el("div");

        const updateDash = () => {
            this.selectedCompare1Index = parseInt(s1.value, 10);
            this.selectedCompare2Index = parseInt(s2.value, 10);

            const d1 =
                this.data.drivers[this.selectedCompare1Index] ||
                this.data.drivers[0];
            const d2 =
                this.data.drivers[this.selectedCompare2Index] ||
                this.data.drivers[1] ||
                this.data.drivers[0];

            const st1 = this.calculateDriverStats(d1);
            const st2 = this.calculateDriverStats(d2);
            const gps = this.getAllGrandsPrix();

            let h2h1 = 0;
            let h2h2 = 0;
            gps.forEach((gp) => {
                const r1 = d1.raceResults?.find((r) => r.grandPrix === gp);
                const r2 = d2.raceResults?.find((r) => r.grandPrix === gp);
                if (r1 && r2) {
                    const p1 = parseInt(r1.pos, 10);
                    const p2 = parseInt(r2.pos, 10);
                    if (!isNaN(p1) && !isNaN(p2)) {
                        if (p1 < p2) h2h1++;
                        else if (p2 < p1) h2h2++;
                    } else if (!isNaN(p1) && isNaN(p2)) {
                        h2h1++;
                    } else if (isNaN(p1) && !isNaN(p2)) {
                        h2h2++;
                    }
                }
            });

            const grid = this.el("div", { style: { marginBottom: "20px" } });

            const createRow = (label, v1, v2, lowerIsBetter = false) => {
                const num1 = parseFloat(String(v1).replace("%", ""));
                const num2 = parseFloat(String(v2).replace("%", ""));
                let col1 = this.textColor;
                let col2 = this.textColor;

                if (!isNaN(num1) && !isNaN(num2) && num1 !== num2) {
                    const isV1Better = lowerIsBetter
                        ? num1 < num2
                        : num1 > num2;
                    if (isV1Better) {
                        col1 = "#00E676";
                        col2 = "#ED1131";
                    } else {
                        col1 = "#ED1131";
                        col2 = "#00E676";
                    }
                }

                return this.el(
                    "div",
                    { className: "compare-grid" },
                    this.el("div", {
                        className: "compare-val",
                        style: { color: col1 },
                        textContent: v1,
                    }),
                    this.el("div", {
                        className: "compare-label",
                        textContent: label,
                    }),
                    this.el("div", {
                        className: "compare-val",
                        style: { color: col2 },
                        textContent: v2,
                    }),
                );
            };

            grid.appendChild(createRow("Total Points", st1.points, st2.points));
            grid.appendChild(
                createRow(
                    "Championship Position",
                    st1.championshipPosition === 1
                        ? "1st"
                        : st1.championshipPosition === 2
                          ? "2nd"
                          : st1.championshipPosition === 3
                            ? "3rd"
                            : st1.championshipPosition + "th",
                    st2.championshipPosition === 1
                        ? "1st"
                        : st2.championshipPosition === 2
                          ? "2nd"
                          : st2.championshipPosition === 3
                            ? "3rd"
                            : st2.championshipPosition + "th",
                    true,
                ),
            );
            grid.appendChild(createRow("H2H Race Finishes", h2h1, h2h2));
            grid.appendChild(createRow("Wins", st1.wins, st2.wins));
            grid.appendChild(createRow("Podiums", st1.podiums, st2.podiums));
            grid.appendChild(createRow("Top 5s", st1.top5, st2.top5));
            grid.appendChild(createRow("Top 10s", st1.top10, st2.top10));
            grid.appendChild(
                createRow(
                    "Best Finish",
                    st1.best === 1
                        ? "1st"
                        : st1.best === 2
                          ? "2nd"
                          : st1.best === 3
                            ? "3rd"
                            : isNaN(st1.best)
                              ? st1.best
                              : st1.best + "th",
                    st2.best === 1
                        ? "1st"
                        : st2.best === 2
                          ? "2nd"
                          : st2.best === 3
                            ? "3rd"
                            : isNaN(st2.best)
                              ? st2.best
                              : st2.best + "th",
                    true,
                ),
            );
            grid.appendChild(
                createRow("Avg Finish", st1.avgPos, st2.avgPos, true),
            );
            grid.appendChild(createRow("DNFs", st1.dnfs, st2.dnfs, true));
            grid.appendChild(
                createRow("Finish %", st1.finishRate, st2.finishRate),
            );
            grid.appendChild(
                createRow("Pts / Race", st1.ptsPerRace, st2.ptsPerRace),
            );
            grid.appendChild(createRow("Races", st1.races, st2.races));

            const compareBoxTitle = this.el("div", {
                className: "stat-value",
                style: {
                    fontSize: "1.2em",
                    marginBottom: "15px",
                    textAlign: "left",
                },
                textContent: "Head to Head Comparison",
            });

            const selectorContainerInside = this.el(
                "div",
                {
                    className: "selector-container",
                    style: { marginBottom: "20px" },
                },
                s1,
                this.el("span", {
                    textContent: "vs",
                    style: { fontWeight: "bold" },
                }),
                s2,
            );

            if (!this.compareDriverChartMode) {
                this.compareDriverChartMode = "cumulative";
            }

            const togglePointsChart = this.el(
                "div",
                {
                    className: "standings-sub-nav",
                    style: { marginTop: "20px", marginBottom: "15px" },
                },
                this.el("button", {
                    className: `standings-nav-btn ${this.compareDriverChartMode === "cumulative" ? "active" : ""}`,
                    textContent: "Cumulative Points",
                    onClick: () => {
                        this.compareDriverChartMode = "cumulative";
                        updateDash();
                    },
                }),
                this.el("button", {
                    className: `standings-nav-btn ${this.compareDriverChartMode === "single" ? "active" : ""}`,
                    textContent: "Points Per Round",
                    onClick: () => {
                        this.compareDriverChartMode = "single";
                        updateDash();
                    },
                }),
                this.el("button", {
                    className: `standings-nav-btn ${this.compareDriverChartMode === "gap" ? "active" : ""}`,
                    textContent: "Points Gap (H2H)",
                    onClick: () => {
                        this.compareDriverChartMode = "gap";
                        updateDash();
                    },
                }),
            );

            const lineCanvas = this.el("canvas");
            const chartBox = this.createChartBox(lineCanvas);

            const heatmapTitle = this.el("div", {
                className: "stat-value",
                style: {
                    fontSize: "1.2em",
                    marginTop: "25px",
                    marginBottom: "15px",
                    textAlign: "left",
                },
                textContent: `${d1.driverName} vs ${d2.driverName} Race Results`,
            });
            const heatmapComponent = this.createHeatmap([d1, d2]);

            let allSortCol = this.compareAllDriversSortCol || "points";
            let allSortAsc =
                this.compareAllDriversSortAsc !== undefined
                    ? this.compareAllDriversSortAsc
                    : false;

            const allTableContainer = this.el("div", {
                style: { overflowX: "auto" },
            });

            const tableTitle = this.el("div", {
                className: "stat-value",
                style: {
                    fontSize: "1.2em",
                    marginBottom: "15px",
                    textAlign: "left",
                },
                textContent: "Drivers leaderboard",
            });

            const allTable = this.el("table", {
                className: "standings-table",
                style: {
                    width: "100%",
                    borderCollapse: "collapse",
                    textAlign: "left",
                },
            });
            const allThead = this.el("thead");
            const allHeaderRow = this.el("tr");

            const allCols = [
                { key: "name", label: "Driver" },
                { key: "team", label: "Team" },
                { key: "points", label: "Points" },
                { key: "wins", label: "Wins" },
                { key: "podiums", label: "Podiums" },
                { key: "top5", label: "Top 5s" },
                { key: "top10", label: "Top 10s" },
                { key: "dnfs", label: "DNFs" },
                { key: "avgPos", label: "Avg Pos" },
            ];

            allCols.forEach((c) => {
                const th = this.el("th", {
                    style: {
                        cursor: "pointer",
                        padding: "10px",
                        borderBottom: `2px solid ${this.borderColor}`,
                    },
                    textContent:
                        c.label +
                        (allSortCol === c.key
                            ? allSortAsc
                                ? " ▲"
                                : " ▼"
                            : ""),
                    onClick: () => {
                        if (this.compareAllDriversSortCol === c.key) {
                            this.compareAllDriversSortAsc =
                                !this.compareAllDriversSortAsc;
                        } else {
                            this.compareAllDriversSortCol = c.key;
                            this.compareAllDriversSortAsc =
                                c.key === "name" ||
                                c.key === "team" ||
                                c.key === "avgPos";
                        }
                        updateDash();
                    },
                });
                allHeaderRow.appendChild(th);
            });
            allThead.appendChild(allHeaderRow);
            allTable.appendChild(allThead);

            const allTbody = this.el("tbody");
            let allDriversData = this.data.drivers.map((d) => {
                const st = this.calculateDriverStats(d);
                return {
                    driver: d,
                    name: d.driverName,
                    team: Array.from(st.cars)[0] || d.car || "-",
                    points: parseFloat(st.points) || 0,
                    wins: parseInt(st.wins, 10) || 0,
                    podiums: parseInt(st.podiums, 10) || 0,
                    top5: parseInt(st.top5, 10) || 0,
                    top10: parseInt(st.top10, 10) || 0,
                    dnfs: parseInt(st.dnfs, 10) || 0,
                    avgPos: parseFloat(st.avgPos) || 99,
                };
            });

            allDriversData.sort((a, b) => {
                let va = a[allSortCol];
                let vb = b[allSortCol];
                if (typeof va === "string") {
                    return allSortAsc
                        ? va.localeCompare(vb)
                        : vb.localeCompare(va);
                }
                return allSortAsc ? va - vb : vb - va;
            });

            allDriversData.forEach((item) => {
                const tr = this.el("tr", {
                    style: { borderBottom: `1px solid ${this.borderColor}` },
                });
                tr.appendChild(
                    this.el("td", {
                        style: {
                            padding: "10px",
                            fontWeight:
                                item.name === d1.driverName ||
                                item.name === d2.driverName
                                    ? "bold"
                                    : "normal",
                        },
                        textContent: item.name,
                    }),
                );
                tr.appendChild(
                    this.el("td", {
                        style: { padding: "10px", opacity: 0.8 },
                        textContent: item.team,
                    }),
                );
                tr.appendChild(
                    this.el("td", {
                        style: { padding: "10px", fontWeight: "bold" },
                        textContent: item.points,
                    }),
                );
                tr.appendChild(
                    this.el("td", {
                        style: { padding: "10px" },
                        textContent: item.wins,
                    }),
                );
                tr.appendChild(
                    this.el("td", {
                        style: { padding: "10px" },
                        textContent: item.podiums,
                    }),
                );
                tr.appendChild(
                    this.el("td", {
                        style: { padding: "10px" },
                        textContent: item.top5,
                    }),
                );
                tr.appendChild(
                    this.el("td", {
                        style: { padding: "10px" },
                        textContent: item.top10,
                    }),
                );
                tr.appendChild(
                    this.el("td", {
                        style: { padding: "10px" },
                        textContent: item.dnfs,
                    }),
                );
                tr.appendChild(
                    this.el("td", {
                        style: { padding: "10px" },
                        textContent: item.avgPos === 99 ? "-" : item.avgPos,
                    }),
                );
                allTbody.appendChild(tr);
            });

            allTable.appendChild(allTbody);
            allTableContainer.appendChild(allTable);

            const mainCard = this.el(
                "div",
                {
                    className: "stat-card",
                    style: { marginTop: "20px", textAlign: "left" },
                },
                compareBoxTitle,
                selectorContainerInside,
                grid,
                togglePointsChart,
                chartBox,
                heatmapTitle,
                heatmapComponent,
            );

            const tableCard = this.el(
                "div",
                {
                    className: "stat-card",
                    style: { marginTop: "20px", textAlign: "left" },
                },
                tableTitle,
                allTableContainer,
            );

            const dashContainer = this.el(
                "div",
                { id: "compare-driver-dash-content" },
                mainCard,
                tableCard,
            );

            const existing = document.getElementById(
                "compare-driver-dash-content",
            );
            if (existing) existing.replaceWith(dashContainer);
            else compareDriverContainer.appendChild(dashContainer);

            const prevChart =
                typeof Chart !== "undefined" && Chart.getChart
                    ? Chart.getChart(lineCanvas)
                    : null;
            if (prevChart) prevChart.destroy();

            let col1 = this.getTeamColor(Array.from(st1.cars)[0] || d1.car);
            let col2 = this.getTeamColor(Array.from(st2.cars)[0] || d2.car);

            if (col1 === col2 && col1 && col1[0] === "#") {
                let num = parseInt(col1.slice(1), 16);
                let r = Math.min(255, Math.max(0, (num >> 16) + 90));
                let g = Math.min(255, Math.max(0, ((num >> 8) & 0x0ff) + 90));
                let b = Math.min(255, Math.max(0, (num & 0x0000ff) + 90));
                col2 = `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
            }

            if (this.compareDriverChartMode === "cumulative") {
                const chart = new Chart(lineCanvas, {
                    type: "line",
                    data: {
                        labels: gps,
                        datasets: [
                            {
                                label: d1.driverName,
                                data: st1.ptsHistory,
                                borderColor: col1,
                                backgroundColor: col1,
                                tension: 0.2,
                                fill: false,
                            },
                            {
                                label: d2.driverName,
                                data: st2.ptsHistory,
                                borderColor: col2,
                                backgroundColor: col2,
                                tension: 0.2,
                                fill: false,
                                borderDash: [5, 5],
                            },
                        ],
                    },
                    options: this.getChartOptions("Driver Points Comparison"),
                });
                this.charts.push(chart);
            } else if (this.compareDriverChartMode === "single") {
                const chart = new Chart(lineCanvas, {
                    type: "bar",
                    data: {
                        labels: gps,
                        datasets: [
                            {
                                label: d1.driverName,
                                data: st1.singlePtsHistory,
                                backgroundColor: col1,
                            },
                            {
                                label: d2.driverName,
                                data: st2.singlePtsHistory,
                                backgroundColor: col2,
                            },
                        ],
                    },
                    options: this.getChartOptions(
                        "Driver Points Per Round Comparison",
                    ),
                });
                this.charts.push(chart);
            } else if (this.compareDriverChartMode === "gap") {
                const gapData = st1.ptsHistory.map((val1, idx) => {
                    const val2 = st2.ptsHistory[idx] || 0;
                    return Number((val2 - val1).toFixed(2));
                });

                const backgroundZonesPlugin = {
                    id: "backgroundZonesPlugin",
                    beforeDraw(chart) {
                        const {
                            ctx,
                            chartArea: { top, bottom, left, right },
                            scales: { y },
                        } = chart;
                        const zeroY = y.getPixelForValue(0);

                        ctx.save();
                        ctx.fillStyle = "rgba(0, 230, 118, 0.3)";
                        ctx.fillRect(
                            left,
                            top,
                            right - left,
                            Math.max(0, zeroY - top),
                        );

                        ctx.fillStyle = "rgba(237, 17, 49, 0.3)";
                        ctx.fillRect(
                            left,
                            Math.min(bottom, zeroY),
                            right - left,
                            Math.max(0, bottom - zeroY),
                        );
                        ctx.restore();
                    },
                };

                const chart = new Chart(lineCanvas, {
                    type: "line",
                    data: {
                        labels: gps,
                        datasets: [
                            {
                                label: `${d1.driverName} (Baseline)`,
                                data: new Array(gps.length).fill(0),
                                borderColor: col1,
                                backgroundColor: col1,
                                borderWidth: 2,
                                pointRadius: 0,
                                fill: false,
                            },
                            {
                                label: `${d2.driverName} vs ${d1.driverName} (Gap)`,
                                data: gapData,
                                borderColor: col2,
                                backgroundColor: col2,
                                borderWidth: 2,
                                tension: 0.2,
                                fill: false,
                            },
                        ],
                    },
                    options: {
                        ...this.getChartOptions(
                            `Points Gap: ${d2.driverName} relative to ${d1.driverName}`,
                        ),
                        scales: {
                            ...this.getChartOptions("").scales,
                            y: {
                                ...this.getChartOptions("").scales?.y,
                                grid: {
                                    color: (context) =>
                                        context.tick.value === 0
                                            ? "rgba(255, 255, 255, 0.4)"
                                            : "rgba(255, 255, 255, 0.1)",
                                },
                            },
                        },
                    },
                    plugins: [backgroundZonesPlugin],
                });
                this.charts.push(chart);
            }
        };

        s1.addEventListener("change", updateDash);
        s2.addEventListener("change", updateDash);

        this.contentWrapper.appendChild(compareDriverContainer);
        updateDash();
    }

    renderCompareTeamsView() {
        if (!this.data || !this.data.constructors) return;

        const s1 = this.el("select", { className: "selector-dropdown" });
        const s2 = this.el("select", { className: "selector-dropdown" });

        this.data.constructors.forEach((c, i) => {
            const opt1 = this.el("option", {
                value: i,
                textContent: c.teamName,
            });
            const opt2 = this.el("option", {
                value: i,
                textContent: c.teamName,
            });
            if (i === this.selectedCompareTeam1Index) opt1.selected = true;
            if (
                i ===
                (this.selectedCompareTeam2Index < this.data.constructors.length
                    ? this.selectedCompareTeam2Index
                    : 1)
            )
                opt2.selected = true;
            s1.appendChild(opt1);
            s2.appendChild(opt2);
        });

        const compareTeamContainer = this.el("div");

        const updateDash = () => {
            this.selectedCompareTeam1Index = parseInt(s1.value, 10);
            this.selectedCompareTeam2Index = parseInt(s2.value, 10);

            const c1 =
                this.data.constructors[this.selectedCompareTeam1Index] ||
                this.data.constructors[0];
            const c2 =
                this.data.constructors[this.selectedCompareTeam2Index] ||
                this.data.constructors[1] ||
                this.data.constructors[0];

            const st1 = this.calculateTeamStats(c1.teamName);
            const st2 = this.calculateTeamStats(c2.teamName);
            const gps = this.getAllGrandsPrix();

            const grid = this.el("div", { style: { marginBottom: "20px" } });

            const createRow = (label, v1, v2, lowerIsBetter = false) => {
                const num1 = parseFloat(v1);
                const num2 = parseFloat(v2);
                let col1 = this.textColor;
                let col2 = this.textColor;

                if (!isNaN(num1) && !isNaN(num2) && num1 !== num2) {
                    const isV1Better = lowerIsBetter
                        ? num1 < num2
                        : num1 > num2;
                    if (isV1Better) {
                        col1 = "#00E676";
                        col2 = "#ED1131";
                    } else {
                        col1 = "#ED1131";
                        col2 = "#00E676";
                    }
                }

                return this.el(
                    "div",
                    { className: "compare-grid" },
                    this.el("div", {
                        className: "compare-val",
                        style: { color: col1 },
                        textContent: v1,
                    }),
                    this.el("div", {
                        className: "compare-label",
                        textContent: label,
                    }),
                    this.el("div", {
                        className: "compare-val",
                        style: { color: col2 },
                        textContent: v2,
                    }),
                );
            };

            grid.appendChild(createRow("Total Points", st1.points, st2.points));
            grid.appendChild(
                createRow(
                    "Championship Position",
                    st1.championshipPosition === 1
                        ? "1st"
                        : st1.championshipPosition === 2
                          ? "2nd"
                          : st1.championshipPosition === 3
                            ? "3rd"
                            : st1.championshipPosition + "th",
                    st2.championshipPosition === 1
                        ? "1st"
                        : st2.championshipPosition === 2
                          ? "2nd"
                          : st2.championshipPosition === 3
                            ? "3rd"
                            : st2.championshipPosition + "th",
                    true,
                ),
            );
            grid.appendChild(createRow("Wins", st1.wins, st2.wins));
            grid.appendChild(createRow("Podiums", st1.podiums, st2.podiums));
            grid.appendChild(createRow("Top 5s", st1.top5, st2.top5));
            grid.appendChild(createRow("Top 10s", st1.top10, st2.top10));
            grid.appendChild(
                createRow(
                    "Best Finish",
                    st1.best === 1
                        ? "1st"
                        : st1.best === 2
                          ? "2nd"
                          : st1.best === 3
                            ? "3rd"
                            : isNaN(st1.best)
                              ? st1.best
                              : st1.best + "th",
                    st2.best === 1
                        ? "1st"
                        : st2.best === 2
                          ? "2nd"
                          : st2.best === 3
                            ? "3rd"
                            : isNaN(st2.best)
                              ? st2.best
                              : st2.best + "th",
                    true,
                ),
            );
            grid.appendChild(
                createRow(
                    "Avg Driver Finish",
                    st1.avgFinish,
                    st2.avgFinish,
                    true,
                ),
            );
            grid.appendChild(createRow("DNFs", st1.dnfs, st2.dnfs, true));
            grid.appendChild(
                createRow("Pts / Race", st1.ptsPerRace, st2.ptsPerRace),
            );

            if (!this.compareTeamChartMode) {
                this.compareTeamChartMode = "cumulative";
            }

            const togglePointsChart = this.el(
                "div",
                { className: "standings-sub-nav" },
                this.el("button", {
                    className: `standings-nav-btn ${this.compareTeamChartMode === "cumulative" ? "active" : ""}`,
                    textContent: "Cumulative Points",
                    onClick: () => {
                        this.compareTeamChartMode = "cumulative";
                        updateDash();
                    },
                }),
                this.el("button", {
                    className: `standings-nav-btn ${this.compareTeamChartMode === "single" ? "active" : ""}`,
                    textContent: "Points Per Round",
                    onClick: () => {
                        this.compareTeamChartMode = "single";
                        updateDash();
                    },
                }),
                this.el("button", {
                    className: `standings-nav-btn ${this.compareTeamChartMode === "gap" ? "active" : ""}`,
                    textContent: "Points Gap (H2H)",
                    onClick: () => {
                        this.compareTeamChartMode = "gap";
                        updateDash();
                    },
                }),
            );

            const lineCanvas = this.el("canvas");
            const chartBox = this.createChartBox(lineCanvas);

            const dashContainer = this.el(
                "div",
                { id: "compare-team-dash-content" },
                grid,
                togglePointsChart,
                chartBox,
            );
            const existing = document.getElementById(
                "compare-team-dash-content",
            );
            if (existing) existing.replaceWith(dashContainer);
            else compareTeamContainer.appendChild(dashContainer);

            const prevChart =
                typeof Chart !== "undefined" && Chart.getChart
                    ? Chart.getChart(lineCanvas)
                    : null;
            if (prevChart) prevChart.destroy();

            let col1 = this.getTeamColor(c1.teamName);
            let col2 = this.getTeamColor(c2.teamName);

            if (col1 === col2 && col1 && col1[0] === "#") {
                let num = parseInt(col1.slice(1), 16);
                let r = Math.min(255, Math.max(0, (num >> 16) + 90));
                let g = Math.min(255, Math.max(0, ((num >> 8) & 0x0ff) + 90));
                let b = Math.min(255, Math.max(0, (num & 0x0000ff) + 90));
                col2 = `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
            }

            if (this.compareTeamChartMode === "cumulative") {
                const chart = new Chart(lineCanvas, {
                    type: "line",
                    data: {
                        labels: gps,
                        datasets: [
                            {
                                label: c1.teamName,
                                data: st1.ptsHistory,
                                borderColor: col1,
                                backgroundColor: col1,
                                tension: 0.2,
                                fill: false,
                            },
                            {
                                label: c2.teamName,
                                data: st2.ptsHistory,
                                borderColor: col2,
                                backgroundColor: col2,
                                tension: 0.2,
                                fill: false,
                                borderDash: [5, 5],
                            },
                        ],
                    },
                    options: this.getChartOptions("Team Points Comparison"),
                });
                this.charts.push(chart);
            } else if (this.compareTeamChartMode === "single") {
                const chart = new Chart(lineCanvas, {
                    type: "bar",
                    data: {
                        labels: gps,
                        datasets: [
                            {
                                label: c1.teamName,
                                data: st1.singlePtsHistory,
                                backgroundColor: col1,
                            },
                            {
                                label: c2.teamName,
                                data: st2.singlePtsHistory,
                                backgroundColor: col2,
                            },
                        ],
                    },
                    options: this.getChartOptions(
                        "Team Points Per Round Comparison",
                    ),
                });
                this.charts.push(chart);
            } else if (this.compareTeamChartMode === "gap") {
                const gapData = st1.ptsHistory.map((val1, idx) => {
                    const val2 = st2.ptsHistory[idx] || 0;
                    return Number((val2 - val1).toFixed(2));
                });

                const backgroundZonesPlugin = {
                    id: "backgroundZonesPlugin",
                    beforeDraw(chart) {
                        const {
                            ctx,
                            chartArea: { top, bottom, left, right },
                            scales: { y },
                        } = chart;
                        const zeroY = y.getPixelForValue(0);

                        ctx.save();
                        ctx.fillStyle = "rgba(237, 17, 49, 0.3)";
                        ctx.fillRect(
                            left,
                            top,
                            right - left,
                            Math.max(0, zeroY - top),
                        );

                        ctx.fillStyle = "rgba(0, 230, 118, 0.3)";
                        ctx.fillRect(
                            left,
                            Math.min(bottom, zeroY),
                            right - left,
                            Math.max(0, bottom - zeroY),
                        );
                        ctx.restore();
                    },
                };

                const chart = new Chart(lineCanvas, {
                    type: "line",
                    data: {
                        labels: gps,
                        datasets: [
                            {
                                label: `${c1.teamName} (Baseline)`,
                                data: new Array(gps.length).fill(0),
                                borderColor: col1,
                                backgroundColor: col1,
                                borderWidth: 2,
                                pointRadius: 0,
                                fill: false,
                            },
                            {
                                label: `${c2.teamName} vs ${c1.teamName} (Gap)`,
                                data: gapData,
                                borderColor: col2,
                                backgroundColor: col2,
                                borderWidth: 2,
                                tension: 0.2,
                                fill: false,
                            },
                        ],
                    },
                    options: {
                        ...this.getChartOptions(
                            `Points Gap: ${c2.teamName} relative to ${c1.teamName}`,
                        ),
                        scales: {
                            ...this.getChartOptions("").scales,
                            y: {
                                ...this.getChartOptions("").scales?.y,
                                grid: {
                                    color: (context) =>
                                        context.tick.value === 0
                                            ? "rgba(255, 255, 255, 0.4)"
                                            : "rgba(255, 255, 255, 0.1)",
                                },
                            },
                        },
                    },
                    plugins: [backgroundZonesPlugin],
                });
                this.charts.push(chart);
            }
        };

        s1.addEventListener("change", updateDash);
        s2.addEventListener("change", updateDash);

        const compareTitle = this.el("div", {
            className: "section-title",
            textContent: "Head to Head Team Comparison",
        });
        const selectorContainer = this.el(
            "div",
            { className: "selector-container" },
            s1,
            this.el("span", {
                textContent: "vs",
                style: { fontWeight: "bold" },
            }),
            s2,
        );

        const compareCard = this.el(
            "div",
            { className: "stat-card" },
            compareTitle,
            selectorContainer,
            compareTeamContainer,
        );

        this.contentWrapper.appendChild(compareCard);
        updateDash();

        const teamsStats = this.data.constructors.map((c) => {
            const stats = this.calculateTeamStats(c.teamName);
            const drivers = Object.entries(stats.drivers);
            drivers.sort((a, b) => b[1] - a[1]);
            const topDriverPts = drivers.length ? drivers[0][1] : 0;
            const dependencyPct =
                stats.points > 0
                    ? ((topDriverPts / stats.points) * 100).toFixed(1)
                    : "0.0";
            return {
                pos: c.pos,
                teamName: c.teamName,
                pts: stats.points,
                wins: stats.wins,
                podiums: stats.podiums,
                top5: stats.top5,
                top10: stats.top10,
                dnfs: stats.dnfs,
                ptsPerRace: stats.ptsPerRace,
                dependencyPct: parseFloat(dependencyPct),
                topDriverName: drivers.length ? drivers[0][0] : "-",
                color: this.getTeamColor(c.teamName),
            };
        });

        const chartsGrid = this.el("div", {
            className: "charts-grid",
            style: { marginTop: "20px" },
        });
        const depCanvas = this.el("canvas");
        const ptsPerRaceCanvas = this.el("canvas");

        chartsGrid.appendChild(this.createChartBox(depCanvas));
        chartsGrid.appendChild(this.createChartBox(ptsPerRaceCanvas));
        this.contentWrapper.appendChild(chartsGrid);

        const teamLabels = teamsStats.map((t) => t.teamName);
        const depData = teamsStats.map((t) => t.dependencyPct);
        const ptsPerRaceData = teamsStats.map((t) => t.ptsPerRace);
        const bgColors = teamsStats.map((t) => t.color);

        const sortDep = (data) => {
            const combined = teamLabels.map((label, index) => ({
                label,
                value: data[index],
                color: bgColors[index],
            }));
            combined.sort((a, b) => {
                const valA = a.value === 0 ? 101 : a.value;
                const valB = b.value === 0 ? 101 : b.value;
                return valA - valB;
            });
            return combined;
        };

        const sortedDepData = sortDep(depData);

        this.charts.push(
            new Chart(depCanvas, {
                type: "bar",
                data: {
                    labels: sortedDepData.map((item) => item.label),
                    datasets: [
                        {
                            label: "Driver Dependency (% points)",
                            data: sortedDepData.map((item) => item.value),
                            backgroundColor: sortedDepData.map(
                                (item) => item.color,
                            ),
                        },
                    ],
                },
                options: this.getChartOptions(
                    "Team Dependency on Top Driver (% points)",
                ),
            }),
        );

        this.charts.push(
            new Chart(ptsPerRaceCanvas, {
                type: "bar",
                data: {
                    labels: teamLabels,
                    datasets: [
                        {
                            label: "Average Points Per Race",
                            data: ptsPerRaceData,
                            backgroundColor: bgColors,
                        },
                    ],
                },
                options: this.getChartOptions("Average Points Per Race"),
            }),
        );

        const teamLeaderboardTitle = this.el("div", {
            className: "section-title",
            textContent: "Constructors Leaderboard",
        });

        const teamColumns = [
            {
                label: "Pos",
                key: "pos",
                getValue: (ts) => parseInt(ts.pos, 10),
                style: { width: "40px" },
            },
            { label: "Team", key: "teamName" },
            {
                label: "Total Pts",
                key: "pts",
                getValue: (ts) => parseFloat(ts.pts),
                style: { textAlign: "right" },
                defaultDir: "desc",
            },
            {
                label: "Pts/Race",
                key: "ptsPerRace",
                getValue: (ts) => parseFloat(ts.ptsPerRace),
                style: { textAlign: "right" },
                defaultDir: "desc",
            },
            {
                label: "Wins",
                key: "wins",
                getValue: (ts) => ts.wins,
                style: { textAlign: "right" },
                defaultDir: "desc",
            },
            {
                label: "Podiums",
                key: "podiums",
                getValue: (ts) => ts.podiums,
                style: { textAlign: "right" },
                defaultDir: "desc",
            },
            {
                label: "Top 5s",
                key: "top5",
                getValue: (ts) => ts.top5,
                style: { textAlign: "right" },
                defaultDir: "desc",
            },
            {
                label: "Top 10s",
                key: "top10",
                getValue: (ts) => ts.top10,
                style: { textAlign: "right" },
                defaultDir: "desc",
            },
            {
                label: "DNFs",
                key: "dnfs",
                getValue: (ts) => ts.dnfs,
                style: { textAlign: "right" },
            },
            {
                label: "Driver Dependency",
                key: "dependencyPct",
                getValue: (ts) => ts.dependencyPct,
                style: { textAlign: "right" },
                defaultDir: "desc",
            },
            { label: "Top Contributor", key: "topDriverName" },
        ];

        const table = this.createSortableTable({
            columns: teamColumns,
            data: teamsStats,
            defaultSortIndex: 0,
            defaultSortDir: "asc",
            rowRenderer: (ts) => {
                const constructor = this.data.constructors.find(
                    (c) => c.teamName === ts.teamName,
                );
                return this.el(
                    "tr",
                    {},
                    this.el(
                        "td",
                        {},
                        this.el("strong", { textContent: ts.pos }),
                    ),
                    this.el(
                        "td",
                        {},
                        this.el("strong", { textContent: ts.teamName }),
                    ),
                    this.el("td", { style: { textAlign: "right" } }, ts.pts),
                    this.el(
                        "td",
                        { style: { textAlign: "right" } },
                        ts.ptsPerRace,
                    ),
                    this.el("td", { style: { textAlign: "right" } }, ts.wins),
                    this.el(
                        "td",
                        { style: { textAlign: "right" } },
                        ts.podiums,
                    ),
                    this.el("td", { style: { textAlign: "right" } }, ts.top5),
                    this.el("td", { style: { textAlign: "right" } }, ts.top10),
                    this.el("td", { style: { textAlign: "right" } }, ts.dnfs),
                    this.el(
                        "td",
                        { style: { textAlign: "right" } },
                        `${ts.dependencyPct}%`,
                    ),
                    this.el("td", {}, ts.topDriverName),
                );
            },
        });

        const leaderboardCard = this.el(
            "div",
            { className: "stat-card" },
            teamLeaderboardTitle,
            this.el("div", { className: "standings-table-wrap" }, table),
        );

        this.contentWrapper.appendChild(leaderboardCard);
    }

    createStatCard(label, value) {
        return this.el(
            "div",
            { className: "stat-card" },
            this.el("div", { className: "stat-value", textContent: value }),
            this.el("div", { className: "stat-label", textContent: label }),
        );
    }

    createHeatmap(drivers, teamFilter = null) {
        const wrapper = this.el("div", {
            style: { overflowX: "auto", marginTop: "20px" },
        });
        const table = this.el("table", { className: "heatmap-table" });
        const gps = this.getAllGrandsPrix();

        const thead = this.el(
            "thead",
            {},
            this.el(
                "tr",
                {},
                this.el("th", { textContent: "Driver" }),
                ...gps.map((gp) =>
                    this.el("th", {
                        textContent: gp.substring(0, 3).toUpperCase(),
                    }),
                ),
            ),
        );

        const tbody = this.el("tbody");
        drivers.forEach((d) => {
            const tr = this.el(
                "tr",
                {},
                this.el("td", {
                    textContent:
                        d.driverCode ||
                        d.driverName.substring(0, 3).toUpperCase(),
                    style: { fontWeight: "bold" },
                }),
            );
            gps.forEach((gp) => {
                const res = d.raceResults?.find((r) => r.grandPrix === gp);
                const td = this.el("td", { textContent: "-" });
                if (res && (!teamFilter || res.car === teamFilter)) {
                    td.textContent =
                        res.pts +
                        " (" +
                        (res.pos === "1"
                            ? "1st"
                            : res.pos === "2"
                              ? "2nd"
                              : res.pos === "3"
                                ? "3rd"
                                : !isNaN(res.pos)
                                  ? res.pos + "th"
                                  : res.pos) +
                        ")";
                    const pNum = parseInt(res.pos, 10);
                    if (pNum === 1) td.className = "podium-first";
                    else if (pNum === 2) td.className = "podium-second";
                    else if (pNum === 3) td.className = "podium-third";
                    else if (!isNaN(pNum) && parseFloat(res.pts) > 0)
                        td.className = "results-points";
                    else if (isNaN(pNum)) td.className = "non-numeric-result";
                }
                tr.appendChild(td);
            });
            tbody.appendChild(tr);
        });

        table.appendChild(thead);
        table.appendChild(tbody);
        wrapper.appendChild(table);
        return wrapper;
    }

    getChartOptions(titleText) {
        return {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: "nearest",
                intersect: false,
            },
            plugins: {
                legend: {
                    labels: {
                        color: this.textColor,
                    },
                },
                title: {
                    display: true,
                    text: titleText,
                    color: this.textColor,
                },
                zoom: {
                    pan: {
                        enabled: true,
                        mode: "x",
                        threshold: 5,
                    },
                    zoom: {
                        wheel: {
                            enabled: true,
                            speed: 0.08,
                        },
                        pinch: {
                            enabled: true,
                        },
                        mode: "xy",
                    },
                },
            },
            scales: {
                x: {
                    ticks: {
                        color: this.textColor,
                    },
                    grid: {
                        color: this.gridColor,
                    },
                },
                y: {
                    ticks: {
                        color: this.textColor,
                    },
                    grid: {
                        color: this.gridColor,
                    },
                },
            },
        };
    }

    getTeamColor(teamName) {
        const palette = {
            "Red Bull Racing": "#4781D7",
            Ferrari: "#ED1131",
            Mercedes: "#00D7B6",
            McLaren: "#F47600",
            "Aston Martin": "#229971",
            Alpine: "#00A1E8",
            Williams: "#1868DB",
            "Racing Bulls": "#6C98FF",
            Audi: "#F50537",
            Cadillac: "#909090",
            "Haas F1 Team": "#9C9FA2",
        };
        return palette[teamName] || "#8b949e";
    }

    getDriverShades(baseHex, count) {
        if (count <= 1) return [baseHex];
        const shades = [];
        const step = 60 / Math.max(1, count - 1);
        for (let i = 0; i < count; i++) {
            const shift = Math.round(-30 + i * step);
            shades.push(this.adjustColor(baseHex, shift));
        }
        return shades;
    }

    adjustColor(color, amount) {
        const hex = color.replace(/^#/, "");
        const num = parseInt(hex, 16);
        let r = (num >> 16) + amount;
        let g = ((num >> 8) & 0x00ff) + amount;
        let b = (num & 0x0000ff) + amount;

        r = Math.min(255, Math.max(0, r));
        g = Math.min(255, Math.max(0, g));
        b = Math.min(255, Math.max(0, b));

        return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
    }
}
