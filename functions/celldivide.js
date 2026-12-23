const CELL_TYPES = {
    leaf: {
        label: "Leaf",
        lifespan: 100
    },
    motor: {
        label: "Motor",
        lifespan: 30
    },
    jaw: {
        label: "Jaw",
        lifespan: 100
    },
    eye: {
        label: "Eye",
        lifespan: 100
    }
};

const MAX_CELL_PERCENT = 100;
const MAX_MOTOR_SPEED = 100;
const MAX_HEALTH = 100;
const BITE_INTERVAL = 1000;
const BITE_LIFESPAN_LOSS = 1;
const BITE_SPEED_MULTIPLIER = 0.9;

class CellCreate {
    constructor(canvas) {
        this.canvas = canvas;
        this.cells = [];
        this.nutrientSystem = null;
        this.eyeSystem = null;
        this.paused = false;
        this.pauseStartedAt = 0;
        this.lastFrameTime = null;
        this.frame = timestamp => {
            if (!this.paused) {
                this.updateMovement(timestamp);
            }
            requestAnimationFrame(this.frame);
        };
        requestAnimationFrame(this.frame);
    }

    parseCellType(value) {
        const entries = value.split(";").map(entry => entry.trim()).filter(Boolean);
        if (entries.length === 0) {
            return { error: "Enter at least one cell type and percentage." };
        }

        const types = [];
        const includedTypes = new Set();
        let totalPercent = 0;

        for (const entry of entries) {
            const match = /^([a-z][a-z -]*):\s*(\d+(?:\.\d+)?)\s*%$/i.exec(entry);
            if (!match) {
                return { error: `Invalid cell type entry: "${entry}". Use a format like "Leaf: 30%;".` };
            }

            const name = match[1].trim().toLowerCase();
            const definition = CELL_TYPES[name];
            if (!definition) {
                return { error: `Unknown cell type: "${match[1].trim()}".` };
            }
            if (includedTypes.has(name)) {
                return { error: `Cell type "${definition.label}" can only be listed once.` };
            }

            const percent = Number(match[2]);
            if (percent > MAX_CELL_PERCENT) {
                return { error: "Each cell type percentage must be 100% or less." };
            }

            includedTypes.add(name);
            totalPercent += percent;
            types.push({ name, definition, percent });
        }

        if (totalPercent > MAX_CELL_PERCENT) {
            return { error: "Cell type percentages cannot add up to more than 100%." };
        }

        return { types };
    }

    create(value) {
        const result = this.parseCellType(value);
        if (result.error) {
            return result;
        }

        const unit = document.createElement("div");
        unit.className = "cell-unit";

        const cell = document.createElement("cell");
        const typeValue = result.types
            .map(({ definition, percent }) => `${definition.label}: ${percent}%;`)
            .join(" ");
        cell.setAttribute("cell-type", typeValue);

        for (const { name, percent } of result.types) {
            if (percent > 0) {
                cell.classList.add(`cell-${name}`);
            }
        }

        cell.setAttribute(
            "aria-label",
            result.types.map(({ definition, percent }) => `${definition.label} ${percent}%`).join(", ")
        );
        unit.appendChild(cell);

        const motor = result.types.find(({ name }) => name === "motor");
        const leaf = result.types.find(({ name }) => name === "leaf");
        const jaw = result.types.find(({ name }) => name === "jaw");
        const eye = result.types.find(({ name }) => name === "eye");
        let eyeSlot = null;
        if (eye && eye.percent > 0) {
            eyeSlot = document.createElement("span");
            eyeSlot.className = "eye-slot";
            eyeSlot.setAttribute("aria-hidden", "true");
            unit.insertBefore(eyeSlot, cell);
        }

        let arrow = null;
        if (motor && motor.percent > 0 && !eyeSlot) {
            arrow = document.createElement("span");
            arrow.className = "motor-direction";
            arrow.setAttribute("aria-hidden", "true");
            unit.appendChild(arrow);
        }

        const energyMeter = this.createMeter("cell-energy", "Energy", MAX_CELL_PERCENT);
        const healthMeter = this.createMeter("cell-health", "Health (HP)", MAX_HEALTH);
        const lifespan = result.types.reduce(
            (total, type) => total + type.definition.lifespan * type.percent / 100,
            0
        );
        const lifespanMeter = this.createMeter("cell-lifespan", "Lifespan (seconds)", lifespan);
        unit.append(energyMeter.element, healthMeter.element, lifespanMeter.element);

        this.canvas.appendChild(unit);
        const maxX = Math.max(0, this.canvas.clientWidth - unit.offsetWidth);
        const maxY = Math.max(0, this.canvas.clientHeight - unit.offsetHeight);
        const x = Math.random() * maxX;
        const y = Math.random() * maxY;

        const cellState = {
            element: unit,
            cell,
            arrow,
            eyeSlot,
            eyePercent: eye ? eye.percent : 0,
            eyeDirection: Math.random() * Math.PI * 2,
            eyeTarget: null,
            energyMeter,
            healthMeter,
            lifespanMeter,
            x,
            y,
            direction: Math.random() * Math.PI * 2,
            nextTurnAt: performance.now() + this.randomTurnDelay(),
            speed: motor ? motor.percent * MAX_MOTOR_SPEED / MAX_CELL_PERCENT : 0,
            speedMultiplier: 1,
            energyUseMultiplier: 1,
            leafPercent: leaf ? leaf.percent : 0,
            motorPercent: motor ? motor.percent : 0,
            jawPercent: jaw ? jaw.percent : 0,
            jawTarget: null,
            jawElement: null,
            jawAttachmentCount: 0,
            nextBiteAt: 0,
            energy: 100,
            health: MAX_HEALTH,
            maxLifespan: lifespan,
            lifeRemaining: lifespan
        };
        this.cells.push(cellState);
        this.updateEnergyMeter(cellState);
        this.updateMeter(cellState.healthMeter, cellState.health);
        this.updateMeter(cellState.lifespanMeter, cellState.lifeRemaining);

        if (arrow) {
            this.updateDirectionArrow(cellState);
        }
        this.positionCell(cellState);
        return { cell };
    }

    randomTurnDelay() {
        return 600 + Math.random() * 1400;
    }

    updateDirectionArrow(position) {
        if (!position.arrow) {
            return;
        }

        const degrees = position.direction * 180 / Math.PI + 90;
        position.arrow.style.setProperty("--direction", `${degrees}deg`);
    }

    createMeter(className, label, max) {
        const element = document.createElement("div");
        element.className = `cell-meter ${className}`;
        element.setAttribute("role", "meter");
        element.setAttribute("aria-label", label);
        element.setAttribute("aria-valuemin", "0");
        element.setAttribute("aria-valuemax", String(max));
        element.title = label;
        const fill = document.createElement("div");
        fill.className = "cell-meter-fill";
        element.appendChild(fill);
        return { element, fill, label, max, displayedPercent: null };
    }

    positionCell(position) {
        position.element.style.left = `${position.x}px`;
        position.element.style.top = `${position.y}px`;
    }

    setNutrientSystem(nutrientSystem) {
        this.nutrientSystem = nutrientSystem;
    }

    setEyeSystem(eyeSystem) {
        this.eyeSystem = eyeSystem;
    }

    setPaused(paused) {
        if (this.paused === paused) {
            return;
        }

        this.paused = paused;
        if (paused) {
            this.pauseStartedAt = performance.now();
            return;
        }

        const pauseDuration = performance.now() - this.pauseStartedAt;
        this.lastFrameTime = performance.now();
        for (const cellState of this.cells) {
            cellState.nextTurnAt += pauseDuration;
            cellState.nextBiteAt += pauseDuration;
        }
        if (this.nutrientSystem) {
            this.nutrientSystem.nextSpawnAt += pauseDuration;
        }
    }

    addNutrients(cellState, amount) {
        cellState.energy = Math.min(MAX_CELL_PERCENT, cellState.energy + amount);
        this.updateEnergyMeter(cellState);
    }

    updateEnergyMeter(cellState) {
        this.updateMeter(cellState.energyMeter, cellState.energy);
    }

    updateMeter(meter, value) {
        const percent = meter.max > 0
            ? Math.max(0, Math.min(100, value / meter.max * 100))
            : 0;
        const displayedPercent = Math.round(percent);
        if (meter.displayedPercent === displayedPercent) {
            return;
        }

        meter.displayedPercent = displayedPercent;
        meter.element.setAttribute("aria-valuenow", String(value));
        meter.element.title = `${meter.label}: ${value.toFixed(1)} / ${meter.max.toFixed(1)}`;
        meter.fill.style.width = `${percent}%`;
        meter.element.classList.toggle("is-low", displayedPercent <= 25);
    }

    updateMovement(timestamp) {
        const elapsed = this.lastFrameTime === null
            ? 0
            : Math.min((timestamp - this.lastFrameTime) / 1000, 0.05);
        this.lastFrameTime = timestamp;

        if (this.eyeSystem) {
            this.eyeSystem.update(timestamp, elapsed);
        }

        for (let index = this.cells.length - 1; index >= 0; index--) {
            const cellState = this.cells[index];
            cellState.lifeRemaining = Math.max(0, cellState.lifeRemaining - elapsed);
            cellState.energy += (
                cellState.leafPercent
                - cellState.motorPercent * cellState.energyUseMultiplier
            ) / 100 * elapsed;
            cellState.energy = Math.max(0, Math.min(MAX_CELL_PERCENT, cellState.energy));
            this.updateEnergyMeter(cellState);
            this.updateMeter(cellState.healthMeter, cellState.health);
            this.updateMeter(cellState.lifespanMeter, cellState.lifeRemaining);

            if (cellState.motorPercent === 0) {
                continue;
            }

            const maxX = Math.max(0, this.canvas.clientWidth - cellState.element.offsetWidth);
            const maxY = Math.max(0, this.canvas.clientHeight - cellState.element.offsetHeight);

            if (!cellState.eyeTarget && timestamp >= cellState.nextTurnAt) {
                cellState.direction = Math.random() * Math.PI * 2;
                cellState.nextTurnAt = timestamp + this.randomTurnDelay();
                this.updateDirectionArrow(cellState);
            }

            const currentSpeed = cellState.speed * cellState.speedMultiplier;
            cellState.x += Math.cos(cellState.direction) * currentSpeed * elapsed;
            cellState.y += Math.sin(cellState.direction) * currentSpeed * elapsed;

            if (cellState.x < 0 || cellState.x > maxX) {
                cellState.x = Math.max(0, Math.min(cellState.x, maxX));
                cellState.direction = Math.PI - cellState.direction;
                this.updateDirectionArrow(cellState);
            }
            if (cellState.y < 0 || cellState.y > maxY) {
                cellState.y = Math.max(0, Math.min(cellState.y, maxY));
                cellState.direction = -cellState.direction;
                this.updateDirectionArrow(cellState);
            }

            this.positionCell(cellState);
        }

        if (this.nutrientSystem) {
            this.nutrientSystem.update(timestamp);
        }

        this.updateJaws(timestamp);

        for (let index = this.cells.length - 1; index >= 0; index--) {
            const cellState = this.cells[index];
            if (cellState.energy <= 0 || cellState.health <= 0 || cellState.lifeRemaining <= 0) {
                this.detachJaw(cellState);
                for (const predator of this.cells) {
                    if (predator.jawTarget === cellState) {
                        this.detachJaw(predator);
                    }
                }
                cellState.element.remove();
                this.cells.splice(index, 1);
            }
        }
    }

    cellsOverlap(first, second) {
        const firstLeft = first.x + (first.element.offsetWidth - first.cell.offsetWidth) / 2;
        const secondLeft = second.x + (second.element.offsetWidth - second.cell.offsetWidth) / 2;
        return firstLeft < secondLeft + second.cell.offsetWidth
            && firstLeft + first.cell.offsetWidth > secondLeft
            && first.y < second.y + second.cell.offsetHeight
            && first.y + first.cell.offsetHeight > second.y;
    }

    attachJaw(attacker, target) {
        const attachment = document.createElement("span");
        attachment.className = "jaw-attachment";
        attachment.setAttribute("aria-label", `Jaw attached, ${attacker.jawPercent}%`);
        attachment.style.setProperty("--jaw-size", `${10 + attacker.jawPercent * 0.35}px`);
        const attachmentIndex = target.jawAttachmentCount++;
        attachment.style.left = `${target.element.offsetWidth - 8 + Math.floor(attachmentIndex / 3) * 10}px`;
        attachment.style.top = `${2 + (attachmentIndex % 3) * 12}px`;
        target.element.appendChild(attachment);
        attacker.jawElement = attachment;
        attacker.jawTarget = target;
    }

    detachJaw(attacker) {
        if (attacker.jawElement) {
            attacker.jawElement.remove();
            attacker.jawElement = null;
        }
        attacker.jawTarget = null;
    }

    bite(attacker, target) {
        target.health = Math.max(0, target.health - attacker.jawPercent);
        target.lifeRemaining = Math.max(0, target.lifeRemaining - BITE_LIFESPAN_LOSS);
        target.speedMultiplier *= BITE_SPEED_MULTIPLIER;
        target.energyUseMultiplier *= BITE_SPEED_MULTIPLIER;
        this.updateMeter(target.healthMeter, target.health);
        this.updateMeter(target.lifespanMeter, target.lifeRemaining);
    }

    updateJaws(timestamp) {
        for (const attacker of this.cells) {
            if (attacker.jawPercent <= 0
                || attacker.energy <= 0
                || attacker.health <= 0
                || attacker.lifeRemaining <= 0) {
                continue;
            }

            if (attacker.jawTarget
                && (attacker.jawTarget.energy <= 0
                    || attacker.jawTarget.health <= 0
                    || attacker.jawTarget.lifeRemaining <= 0)) {
                this.detachJaw(attacker);
            }

            if (!attacker.jawTarget) {
                const target = this.cells.find(cellState =>
                    cellState !== attacker
                    && cellState.energy > 0
                    && cellState.health > 0
                    && cellState.lifeRemaining > 0
                    && this.cellsOverlap(attacker, cellState)
                );
                if (!target) {
                    continue;
                }

                this.attachJaw(attacker, target);
                this.bite(attacker, target);
                attacker.nextBiteAt = timestamp + BITE_INTERVAL;
                continue;
            }

            if (timestamp >= attacker.nextBiteAt) {
                this.bite(attacker, attacker.jawTarget);
                attacker.nextBiteAt = timestamp + BITE_INTERVAL;
            }
        }
    }
}

const cellCreator = new CellCreate(document.getElementById("cell-canvas"));
const cellTypeInput = document.getElementById("cell-type-input");
const cellTypeError = document.getElementById("cell-type-error");
const createCellButton = document.getElementById("create-cell-button");

function createCellFromInput() {
    const result = cellCreator.create(cellTypeInput.value);
    if (result.error) {
        cellTypeError.textContent = result.error;
        cellTypeInput.setAttribute("aria-invalid", "true");
        return;
    }

    cellTypeError.textContent = "";
    cellTypeInput.removeAttribute("aria-invalid");
}

createCellFromInput();
createCellButton.addEventListener("click", createCellFromInput);
