class CalendarUI {
    constructor(containerId = "calendar") {
        this.container = document.getElementById(containerId);
        this.data = null;
        this.datasets = new Map();
        this.f1Circuits = [];
        this.geoJsonCache = new Map();
        this.countdownInterval = null;
        this.globe = null;
    }

    async fetchNextCalendar() {
        try {
            const res = await fetch("/api/calendar/next");
            if (!res.ok) return null;
            const data = await res.json();
            return data && Array.isArray(data.races) && data.races.length
                ? data
                : null;
        } catch {
            return null;
        }
    }

    async init() {
        if (!this.container) return;
        try {
            const [response, nextData] = await Promise.all([
                fetch("/api/calendar"),
                this.fetchNextCalendar(),
                this.loadCircuits(),
            ]);
            if (!response.ok) throw new Error("Network response was not ok");
            this.data = await response.json();
            this.datasets.set(this.data.year, this.data);
            if (nextData) this.datasets.set(nextData.year, nextData);
            this.render();
        } catch (error) {
            this.renderError(error);
        }
    }

    selectYear(year) {
        const data = this.datasets.get(year);
        if (!data || data === this.data) return;
        this.data = data;
        this.render();
    }

    createYearMenu() {
        if (this.datasets.size < 2) return null;

        const menu = document.createElement("nav");
        menu.className = "calendar-year-menu";

        [...this.datasets.keys()]
            .sort((a, b) => a - b)
            .forEach((year) => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "calendar-year-button";
                button.textContent = year;

                const isActive = this.data.year === year;
                if (isActive) button.classList.add("active");
                button.setAttribute("aria-pressed", String(isActive));

                button.addEventListener("click", () => this.selectYear(year));
                menu.appendChild(button);
            });

        return menu;
    }

    async loadCircuits() {
        try {
            const res = await fetch("scripts/livetiming/circuits.json");
            if (!res.ok) {
                throw new Error("Circuits not found");
            }
            const data = await res.json();
            this.f1Circuits = Array.isArray(data) ? data : [];
        } catch (e) {
            this.f1Circuits = [];
        }
    }

    async fetchCircuitGeoJson(circuitEntry) {
        if (!circuitEntry) return null;

        const inlineGeo =
            circuitEntry.geojson ||
            circuitEntry.geometry ||
            circuitEntry.trackGeoJson ||
            circuitEntry.track ||
            (circuitEntry.type && circuitEntry.coordinates
                ? circuitEntry
                : null) ||
            (circuitEntry.type === "FeatureCollection" ||
            circuitEntry.type === "Feature"
                ? circuitEntry
                : null);

        if (inlineGeo) return inlineGeo;

        const id = circuitEntry.id;
        if (!id) return null;

        if (this.geoJsonCache.has(id)) {
            return this.geoJsonCache.get(id);
        }

        try {
            const res = await fetch(`circuits/${id}.geojson`);
            if (res.ok) {
                const geo = await res.json();
                this.geoJsonCache.set(id, geo);
                return geo;
            }
        } catch {
            this.geoJsonCache.set(id, null);
        }

        this.geoJsonCache.set(id, null);
        return null;
    }

    renderError(error) {
        if (this.countdownInterval) clearInterval(this.countdownInterval);
        this.container.textContent = "";
        const errDiv = document.createElement("div");
        errDiv.className = "calendar-error";
        errDiv.textContent = `Error loading calendar: ${error.message}`;
        this.container.appendChild(errDiv);
    }

    render() {
        if (this.countdownInterval) clearInterval(this.countdownInterval);
        this.container.textContent = "";

        if (!this.data || !Array.isArray(this.data.races)) {
            const noDataDiv = document.createElement("div");
            noDataDiv.className = "calendar-error";
            noDataDiv.textContent = "No calendar data available.";
            this.container.appendChild(noDataDiv);
            return;
        }

        const header = document.createElement("div");
        header.className = "calendar-header";

        const yearMenu = this.createYearMenu();
        if (yearMenu) header.appendChild(yearMenu);

        const title = document.createElement("h1");
        title.className = "calendar-title";
        title.textContent = `F1 ${this.data.year || ""} Race Calendar`;
        header.appendChild(title);
        this.container.appendChild(header);

        const activeRaceIndex = this.findActiveOrNextRaceIndex(this.data.races);

        if (activeRaceIndex !== -1) {
            this.container.appendChild(
                this.createHeroNextRace(this.data.races[activeRaceIndex]),
            );
        }

        this.createGlobeSection();

        const standardRaces = this.data.races.filter((r) => !r.isTesting);
        const testingRaces = this.data.races.filter((r) => r.isTesting);

        const grid = document.createElement("div");
        grid.className = "calendar-grid";

        standardRaces.forEach((race) => {
            const originalIndex = this.data.races.indexOf(race);
            grid.appendChild(
                this.createRaceCard(race, originalIndex === activeRaceIndex),
            );
        });

        this.container.appendChild(grid);

        if (testingRaces.length > 0) {
            const testingSection = document.createElement("div");
            testingSection.className = "testing-section";

            const testingTitle = document.createElement("h2");
            testingTitle.className = "testing-section-title";
            testingTitle.textContent = "Pre-Season Testing";
            testingSection.appendChild(testingTitle);

            const testingGrid = document.createElement("div");
            testingGrid.className = "calendar-grid testing-grid";

            testingRaces.forEach((race) => {
                const originalIndex = this.data.races.indexOf(race);
                testingGrid.appendChild(
                    this.createRaceCard(
                        race,
                        originalIndex === activeRaceIndex,
                    ),
                );
            });

            testingSection.appendChild(testingGrid);
            this.container.appendChild(testingSection);
        }
    }

    extractGeoJsonLines(geo) {
        const lines = [];
        if (!geo || typeof geo !== "object") return lines;

        const target = geo.type === "Feature" ? geo.geometry : geo;
        if (!target) return lines;

        if (
            target.type === "FeatureCollection" &&
            Array.isArray(target.features)
        ) {
            target.features.forEach((f) => {
                lines.push(...this.extractGeoJsonLines(f));
            });
            return lines;
        }

        if (
            target.type === "GeometryCollection" &&
            Array.isArray(target.geometries)
        ) {
            target.geometries.forEach((g) => {
                lines.push(...this.extractGeoJsonLines(g));
            });
            return lines;
        }

        if (target.type === "LineString" && Array.isArray(target.coordinates)) {
            lines.push(target.coordinates);
        } else if (
            target.type === "MultiLineString" &&
            Array.isArray(target.coordinates)
        ) {
            target.coordinates.forEach((ring) => {
                if (Array.isArray(ring)) lines.push(ring);
            });
        } else if (
            target.type === "Polygon" &&
            Array.isArray(target.coordinates)
        ) {
            target.coordinates.forEach((ring) => {
                if (Array.isArray(ring)) lines.push(ring);
            });
        } else if (
            target.type === "MultiPolygon" &&
            Array.isArray(target.coordinates)
        ) {
            target.coordinates.forEach((poly) => {
                if (Array.isArray(poly)) {
                    poly.forEach((ring) => {
                        if (Array.isArray(ring)) lines.push(ring);
                    });
                }
            });
        }

        return lines;
    }

    computeLinesBounds(lines) {
        let minLon = Infinity;
        let maxLon = -Infinity;
        let minLat = Infinity;
        let maxLat = -Infinity;

        lines.forEach((ring) => {
            ring.forEach((c) => {
                if (Array.isArray(c) && c.length >= 2) {
                    const lon = Number(c[0]);
                    const lat = Number(c[1]);
                    if (Number.isFinite(lon) && Number.isFinite(lat)) {
                        if (lon < minLon) minLon = lon;
                        if (lon > maxLon) maxLon = lon;
                        if (lat < minLat) minLat = lat;
                        if (lat > maxLat) maxLat = lat;
                    }
                }
            });
        });

        if (!Number.isFinite(minLon)) return null;

        return {
            minLon,
            maxLon,
            minLat,
            maxLat,
            centerLon: (minLon + maxLon) / 2,
            centerLat: (minLat + maxLat) / 2,
            spanDeg: Math.max(maxLon - minLon, maxLat - minLat),
        };
    }

    findMatchingCircuitMeta(raceItem) {
        if (!Array.isArray(this.f1Circuits) || !this.f1Circuits.length)
            return null;

        const raceName = (
            raceItem.race.circuitOfficialName ||
            raceItem.race.grandPrix ||
            ""
        ).toLowerCase();
        const raceLoc = (raceItem.race.circuitLocation || "").toLowerCase();

        let best = null;
        let bestDist = Infinity;
        for (const c of this.f1Circuits) {
            if (typeof c.lat === "number" && typeof c.lon === "number") {
                const dist = Math.hypot(
                    c.lat - raceItem.lat,
                    c.lon - raceItem.lon,
                );
                if (dist < bestDist) {
                    bestDist = dist;
                    best = c;
                }
            }
        }
        if (best && bestDist < 0.6) return best;

        return (
            this.f1Circuits.find((c) => {
                const cName = (c.name || "").toLowerCase();
                const cLoc = (c.location || "").toLowerCase();
                return (
                    (cName &&
                        raceName &&
                        (raceName.includes(cName) ||
                            cName.includes(raceName))) ||
                    (cLoc &&
                        raceLoc &&
                        (cLoc.includes(raceLoc) || raceLoc.includes(cLoc)))
                );
            }) || null
        );
    }

    createGlobeSection() {
        if (this.globe && typeof this.globe.stop === "function") {
            this.globe.stop();
        }
        const globe = new CalendarGlobe(this);
        this.globe = globe;
        this.container.appendChild(globe.build());
        globe.start();
    }

    createHeroNextRace(race) {
        const hero = document.createElement("section");
        hero.className = "next-race-hero";

        const content = document.createElement("div");
        content.className = "hero-content";

        const label = document.createElement("div");
        label.className = "hero-label";
        label.textContent = "NEXT EVENT";
        content.appendChild(label);

        const title = document.createElement("h2");
        title.className = "hero-title";
        title.textContent = race.grandPrix || "Grand Prix";
        content.appendChild(title);

        const location = document.createElement("div");
        location.className = "hero-location";
        location.textContent =
            [race.circuitLocation, race.country].filter(Boolean).join(", ") ||
            "Location TBD";

        content.appendChild(location);

        const sessions = Array.isArray(race.sessions)
            ? race.sessions.filter(Boolean)
            : [];

        const nextSession = sessions.find(
            (s) => s.startTime && new Date(s.startTime).getTime() > Date.now(),
        );

        const countdown = document.createElement("div");
        countdown.className = "hero-countdown";

        const countdownLabel = document.createElement("div");
        countdownLabel.className = "hero-countdown-label";
        countdownLabel.textContent = nextSession
            ? `COUNTDOWN TO ${nextSession.name || "NEXT SESSION"}`
            : "WEEKEND STATUS";

        countdown.appendChild(countdownLabel);

        const countdownValue = document.createElement("div");
        countdownValue.className = "hero-countdown-value";
        countdown.appendChild(countdownValue);

        const updateCountdown = () => {
            const target = nextSession
                ? new Date(nextSession.startTime).getTime()
                : 0;

            const diff = target - Date.now();

            if (!nextSession) {
                countdownValue.textContent = "Schedule unavailable";
            } else if (diff <= 0) {
                countdownValue.textContent = "SESSION IN PROGRESS / COMPLETED";
            } else {
                const days = Math.floor(diff / 86400000);
                const hours = Math.floor((diff % 86400000) / 3600000);
                const minutes = Math.floor((diff % 3600000) / 60000);
                const seconds = Math.floor((diff % 60000) / 1000);

                countdownValue.textContent = `${days}d ${hours}h ${minutes}m ${seconds}s`;
            }
        };

        updateCountdown();

        this.countdownInterval = setInterval(updateCountdown, 1000);

        content.appendChild(countdown);
        hero.appendChild(content);

        const schedule = document.createElement("div");
        schedule.className = "hero-weekend-schedule";

        const scheduleTitle = document.createElement("div");
        scheduleTitle.className = "hero-schedule-title";
        scheduleTitle.textContent = "WEEKEND SCHEDULE";
        schedule.appendChild(scheduleTitle);

        if (sessions.length) {
            sessions.forEach((session) => {
                const row = document.createElement("div");
                row.className = "hero-session-row";

                const name = document.createElement("span");
                name.className = "hero-session-name";
                name.textContent = session.name || "Session";

                const date = document.createElement("span");
                date.className = "hero-session-date";

                const d = session.startTime
                    ? new Date(session.startTime)
                    : null;

                date.textContent =
                    d && !Number.isNaN(d.getTime())
                        ? d.toLocaleString([], {
                              weekday: "short",
                              day: "2-digit",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                          })
                        : "TBD";

                if (nextSession === session) {
                    row.classList.add("next-session");
                }

                row.append(name, date);
                schedule.appendChild(row);
            });
        } else {
            const empty = document.createElement("div");
            empty.className = "hero-session-row";
            empty.textContent = "Session times will be announced";
            schedule.appendChild(empty);
        }

        hero.appendChild(schedule);

        return hero;
    }

    findNextSession(race) {
        if (!Array.isArray(race.sessions) || race.sessions.length === 0) {
            return null;
        }

        const now = new Date();

        const upcoming = race.sessions.find(
            (s) => s.startTime && new Date(s.startTime) > now,
        );

        return upcoming || race.sessions[race.sessions.length - 1];
    }

    findActiveOrNextRaceIndex(races) {
        const now = new Date();

        const upcomingIndex = races.findIndex((race) => {
            if (race.isNext || race.isCurrent || race.isLive) return true;

            if (Array.isArray(race.sessions) && race.sessions.length > 0) {
                const lastSession = race.sessions[race.sessions.length - 1];

                if (
                    lastSession.startTime &&
                    new Date(lastSession.startTime) >= now
                ) {
                    return true;
                }
            }

            return false;
        });

        return upcomingIndex !== -1
            ? upcomingIndex
            : races.findIndex((r) => !r.isTesting);
    }

    createRaceCard(race, isNextOrCurrent = false) {
        const card = document.createElement("div");
        card.className = "race-card";

        if (race.isTesting) {
            card.classList.add("testing-card");
        }

        if (isNextOrCurrent || race.isNext || race.isCurrent) {
            card.classList.add("next-race-card");
        }

        const topRow = document.createElement("div");
        topRow.className = "race-card-top";

        const roundBadge = document.createElement("span");
        roundBadge.className = "race-round-badge";
        roundBadge.textContent = race.round || "TEST";
        topRow.appendChild(roundBadge);

        const datesBadge = document.createElement("span");
        datesBadge.className = "race-dates-badge";
        datesBadge.textContent = race.dates || "TBD";
        topRow.appendChild(datesBadge);

        card.appendChild(topRow);

        const title = document.createElement("h2");
        title.className = "race-title";
        title.textContent = race.grandPrix || "Grand Prix";
        card.appendChild(title);

        const location = document.createElement("div");
        location.className = "race-location";

        location.textContent =
            [race.circuitLocation, race.country].filter(Boolean).join(", ") ||
            "Location TBD";

        card.appendChild(location);

        if (race.mapImage || race.outlineImage) {
            const trackContainer = document.createElement("div");
            trackContainer.className = "race-track-container";

            const trackImg = document.createElement("img");
            trackImg.className = "race-track-img";
            trackImg.src = race.mapImage || race.outlineImage;
            trackImg.alt = `${race.circuitOfficialName || "Circuit"} layout`;
            trackImg.loading = "lazy";

            trackContainer.appendChild(trackImg);
            card.appendChild(trackContainer);
        }

        const detailsGrid = document.createElement("div");
        detailsGrid.className = "race-details-grid";

        this.addDetailItem(detailsGrid, "Circuit", race.circuitOfficialName);

        this.addDetailItem(detailsGrid, "Type", race.circuitType);

        this.addDetailItem(
            detailsGrid,
            "Length",
            race.trackLengthKm ? `${race.trackLengthKm} km` : null,
        );

        this.addDetailItem(detailsGrid, "Laps", race.laps);

        this.addDetailItem(
            detailsGrid,
            "Distance",
            race.distanceKm ? `${race.distanceKm} km` : null,
        );

        if (race.fastestLap && typeof race.fastestLap === "object") {
            const { time, driver, season } = race.fastestLap;

            if (time) {
                const info = [driver, season].filter(Boolean).join(", ");
                const lapStr = info ? `${time} (${info})` : time;

                this.addDetailItem(detailsGrid, "Lap Record", lapStr);
            }
        }

        card.appendChild(detailsGrid);

        if (Array.isArray(race.sessions) && race.sessions.length > 0) {
            const sessionsContainer = document.createElement("div");
            sessionsContainer.className = "race-sessions";

            const sessionsTitle = document.createElement("div");
            sessionsTitle.className = "sessions-title";
            sessionsTitle.textContent = "Schedule";
            sessionsContainer.appendChild(sessionsTitle);

            const sessionsList = document.createElement("div");
            sessionsList.className = "sessions-list";

            race.sessions.forEach((session) => {
                if (!session) return;

                const sessionRow = document.createElement("div");
                sessionRow.className = "session-row";

                const nameSpan = document.createElement("span");
                nameSpan.className = "session-name";
                nameSpan.textContent = session.name || "Session";

                const timeSpan = document.createElement("span");
                timeSpan.className = "session-time";
                timeSpan.textContent = this.formatSessionTime(
                    session.startTime,
                );

                sessionRow.append(nameSpan, timeSpan);
                sessionsList.appendChild(sessionRow);
            });

            sessionsContainer.appendChild(sessionsList);
            card.appendChild(sessionsContainer);
        }

        return card;
    }

    addDetailItem(parent, label, value) {
        if (value === null || value === undefined || value === "") return;

        const item = document.createElement("div");
        item.className = "race-detail-item";

        const lbl = document.createElement("span");
        lbl.className = "race-detail-label";
        lbl.textContent = label;

        const val = document.createElement("span");
        val.className = "race-detail-value";
        val.textContent = value;

        item.append(lbl, val);
        parent.appendChild(item);
    }

    formatSessionTime(isoString) {
        if (!isoString) return "TBD";

        const date = new Date(isoString);

        if (isNaN(date.getTime())) return "TBD";

        return date.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
        });
    }
}

document.addEventListener("DOMContentLoaded", () => {
    const calendar = new CalendarUI();
    calendar.init();
});
