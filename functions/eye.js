const EYE_TARGET_TYPES = ["Leaf", "Motor", "Jaw", "Eye", "Nutrient"];

class EyeSystem {
    constructor(cellCreator) {
        this.cellCreator = cellCreator;
        this.settings = this.defaultSettings();
    }

    defaultSettings() {
        return {
            scanSpeed: 90,
            fieldOfView: 10,
            Motor: {
                seek: ["Nutrient"],
                avoid: ["Jaw"]
            },
            Jaw: {
                seek: ["Leaf", "Motor", "Nutrient"],
                avoid: []
            }
        };
    }

    setSettings(settings) {
        this.settings = settings;
    }

    parseConfiguration(text) {
        let parsed;
        try {
            parsed = JSON.parse(text);
        } catch (error) {
            if (error instanceof SyntaxError) {
                return { error: `Invalid JSON: ${error.message}` };
            }
            throw error;
        }

        if (!this.isRecord(parsed) || !this.isRecord(parsed.Eye)) {
            return { error: 'The JSON root must contain an "Eye" object.' };
        }
        if (Object.keys(parsed).some(key => key !== "Eye")) {
            return { error: 'Only the "Eye" root key is allowed.' };
        }

        const eye = parsed.Eye;
        const defaultSettings = this.defaultSettings();
        const invalidEyeKey = Object.keys(eye).find(
            key => !["scanSpeed", "fieldOfView", "Motor", "Jaw"].includes(key)
        );
        if (invalidEyeKey) {
            return { error: `Unknown Eye setting: "${invalidEyeKey}".` };
        }

        const scanSpeed = eye.scanSpeed === undefined ? defaultSettings.scanSpeed : eye.scanSpeed;
        if (typeof scanSpeed !== "number" || !Number.isFinite(scanSpeed) || scanSpeed < 1 || scanSpeed > 360) {
            return { error: "Eye.scanSpeed must be a number from 1 to 360 degrees per second." };
        }

        const fieldOfView = eye.fieldOfView === undefined
            ? defaultSettings.fieldOfView
            : eye.fieldOfView;
        if (typeof fieldOfView !== "number"
            || !Number.isFinite(fieldOfView)
            || fieldOfView < 1
            || fieldOfView > 90) {
            return { error: "Eye.fieldOfView must be a number from 1 to 90 degrees." };
        }

        const motor = this.validateProfile(eye.Motor, "Motor", defaultSettings.Motor);
        if (motor.error) {
            return motor;
        }
        const jaw = this.validateProfile(eye.Jaw, "Jaw", defaultSettings.Jaw);
        if (jaw.error) {
            return jaw;
        }

        return {
            settings: {
                scanSpeed,
                fieldOfView,
                Motor: motor.profile,
                Jaw: jaw.profile
            }
        };
    }

    validateProfile(profile, name, defaults) {
        if (profile === undefined) {
            return { profile: { seek: [...defaults.seek], avoid: [...defaults.avoid] } };
        }
        if (!this.isRecord(profile)) {
            return { error: `Eye.${name} must be an object.` };
        }

        const invalidKey = Object.keys(profile).find(key => key !== "seek" && key !== "avoid");
        if (invalidKey) {
            return { error: `Unknown Eye.${name} setting: "${invalidKey}".` };
        }

        const seek = this.validateTypeList(profile.seek, defaults.seek, `Eye.${name}.seek`);
        if (seek.error) {
            return seek;
        }
        const avoid = this.validateTypeList(profile.avoid, defaults.avoid, `Eye.${name}.avoid`);
        if (avoid.error) {
            return avoid;
        }
        return { profile: { seek: seek.types, avoid: avoid.types } };
    }

    validateTypeList(value, defaults, fieldName) {
        if (value === undefined) {
            return { types: [...defaults] };
        }
        if (!Array.isArray(value)) {
            return { error: `${fieldName} must be an array of allowed type names.` };
        }

        const types = [];
        for (const type of value) {
            if (typeof type !== "string" || !EYE_TARGET_TYPES.includes(type)) {
                return {
                    error: `${fieldName} entries must be one of: ${EYE_TARGET_TYPES.join(", ")}.`
                };
            }
            if (types.includes(type)) {
                return { error: `${fieldName} cannot contain duplicate types.` };
            }
            types.push(type);
        }
        return { types };
    }

    isRecord(value) {
        return value !== null && typeof value === "object" && !Array.isArray(value);
    }

    update(timestamp, elapsed) {
        for (const cellState of this.cellCreator.cells) {
            if (cellState.eyePercent <= 0 || !cellState.eyeSlot) {
                continue;
            }

            const range = Math.hypot(this.cellCreator.canvas.clientWidth, this.cellCreator.canvas.clientHeight)
                * cellState.eyePercent / 100;
            const fieldOfView = this.settings.fieldOfView * Math.PI / 180;
            const width = Math.max(6, range * Math.tan(fieldOfView / 2) * 2);
            cellState.eyeSlot.style.setProperty("--eye-range", `${range}px`);
            cellState.eyeSlot.style.setProperty("--eye-width", `${width}px`);

            const visibleObjects = this.findVisibleObjects(cellState, range, fieldOfView);
            const target = this.chooseTarget(cellState, visibleObjects);
            if (target) {
                cellState.eyeTarget = target.object;
                cellState.eyeDirection = target.angle;
                if (cellState.motorPercent > 0) {
                    const movementDirection = target.action === "dodge"
                        ? target.angle + Math.PI
                        : target.angle;
                    cellState.direction = this.avoidCanvasEdge(cellState, movementDirection);
                }
            } else {
                cellState.eyeTarget = null;
                cellState.eyeDirection = this.normalizeAngle(
                    cellState.eyeDirection + this.settings.scanSpeed * Math.PI / 180 * elapsed
                );
            }

            const degrees = cellState.eyeDirection * 180 / Math.PI;
            cellState.eyeSlot.style.setProperty("--eye-direction", `${degrees}deg`);
        }
    }

    findVisibleObjects(observer, range, fieldOfView) {
        const observerX = observer.x + observer.element.offsetWidth / 2;
        const observerY = observer.y + observer.cell.offsetHeight / 2;
        const visibleObjects = [];
        const addIfVisible = (object, kind, x, y) => {
            const deltaX = x - observerX;
            const deltaY = y - observerY;
            const distance = Math.hypot(deltaX, deltaY);
            const angle = Math.atan2(deltaY, deltaX);
            const angleDifference = Math.abs(this.normalizeAngle(angle - observer.eyeDirection));

            if (distance <= range && angleDifference <= fieldOfView / 2) {
                visibleObjects.push({ object, kind, x, y, distance, angle });
            }
        };

        for (const cellState of this.cellCreator.cells) {
            if (cellState === observer
                || cellState.energy <= 0
                || cellState.health <= 0
                || cellState.lifeRemaining <= 0) {
                continue;
            }

            addIfVisible(
                cellState,
                "cell",
                cellState.x + cellState.element.offsetWidth / 2,
                cellState.y + cellState.cell.offsetHeight / 2
            );
        }

        const nutrientSystem = this.cellCreator.nutrientSystem;
        if (nutrientSystem) {
            for (const nutrient of nutrientSystem.nutrients) {
                addIfVisible(
                    nutrient,
                    "nutrient",
                    nutrient.x + nutrient.diameter / 2,
                    nutrient.y + nutrient.diameter / 2
                );
            }
        }

        return visibleObjects.sort((first, second) => first.distance - second.distance);
    }

    chooseTarget(cellState, visibleObjects) {
        if (cellState.motorPercent <= 0) {
            return null;
        }

        const profile = cellState.jawPercent > 0 ? this.settings.Jaw : this.settings.Motor;
        const typeMatches = (candidate, type) => this.getObjectTypes(candidate).includes(type);
        const threat = visibleObjects.find(candidate =>
            profile.avoid.some(type => typeMatches(candidate, type))
        );
        if (threat) {
            return { ...threat, action: "dodge" };
        }

        const target = visibleObjects.find(candidate =>
            profile.seek.some(type => typeMatches(candidate, type))
        );
        return target ? { ...target, action: "seek" } : null;
    }

    getObjectTypes(candidate) {
        if (candidate.kind === "nutrient") {
            return ["Nutrient"];
        }

        const cellState = candidate.object;
        const types = [];
        if (cellState.leafPercent > 0) {
            types.push("Leaf");
        }
        if (cellState.motorPercent > 0) {
            types.push("Motor");
        }
        if (cellState.jawPercent > 0) {
            types.push("Jaw");
        }
        if (cellState.eyePercent > 0) {
            types.push("Eye");
        }
        return types;
    }

    avoidCanvasEdge(cellState, direction) {
        const maxX = Math.max(0, this.cellCreator.canvas.clientWidth - cellState.element.offsetWidth);
        const maxY = Math.max(0, this.cellCreator.canvas.clientHeight - cellState.element.offsetHeight);
        const step = Math.max(1, cellState.speed * cellState.speedMultiplier * 0.05);
        const nextX = cellState.x + Math.cos(direction) * step;
        const nextY = cellState.y + Math.sin(direction) * step;

        if (nextX < 0 || nextX > maxX || nextY < 0 || nextY > maxY) {
            return Math.atan2(
                this.cellCreator.canvas.clientHeight / 2 - cellState.y,
                this.cellCreator.canvas.clientWidth / 2 - cellState.x
            );
        }

        return direction;
    }

    normalizeAngle(angle) {
        return Math.atan2(Math.sin(angle), Math.cos(angle));
    }
}

const eyeSystem = new EyeSystem(cellCreator);
cellCreator.setEyeSystem(eyeSystem);
