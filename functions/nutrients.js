const NUTRIENT_SIZES = [
    { name: "large", label: "Large", amount: 50, diameter: 22 },
    { name: "medium", label: "Medium", amount: 25, diameter: 16 },
    { name: "small", label: "Small", amount: 12.5, diameter: 10 }
];

const NUTRIENT_SPAWN_INTERVAL = 2250;
const MAX_NUTRIENTS = 40;

class NutrientSystem {
    constructor(cellCreator) {
        this.cellCreator = cellCreator;
        this.canvas = cellCreator.canvas;
        this.nutrients = [];
        this.nextSpawnAt = performance.now();
        this.counter = document.getElementById("nutrient-status");
        this.updateCounter();
    }

    update(timestamp) {
        if (timestamp >= this.nextSpawnAt) {
            if (this.nutrients.length < MAX_NUTRIENTS) {
                this.spawn();
            }
            this.nextSpawnAt = timestamp + NUTRIENT_SPAWN_INTERVAL;
        }

        this.collect();
    }

    spawn() {
        const type = NUTRIENT_SIZES[Math.floor(Math.random() * NUTRIENT_SIZES.length)];
        const element = document.createElement("div");
        element.className = `nutrient nutrient-${type.name}`;
        element.setAttribute("role", "img");
        element.setAttribute("aria-label", `${type.label} nutrient, ${type.amount}%`);
        element.title = `${type.label} nutrient (+${type.amount}%)`;
        element.style.width = `${type.diameter}px`;
        element.style.height = `${type.diameter}px`;
        this.canvas.appendChild(element);

        const maxX = Math.max(0, this.canvas.clientWidth - type.diameter);
        const maxY = Math.max(0, this.canvas.clientHeight - type.diameter);
        const nutrient = {
            element,
            amount: type.amount,
            diameter: type.diameter,
            x: Math.random() * maxX,
            y: Math.random() * maxY
        };
        element.style.left = `${nutrient.x}px`;
        element.style.top = `${nutrient.y}px`;
        this.nutrients.push(nutrient);
        this.updateCounter();
    }

    collect() {
        for (let nutrientIndex = this.nutrients.length - 1; nutrientIndex >= 0; nutrientIndex--) {
            const nutrient = this.nutrients[nutrientIndex];

            for (const cellState of this.cellCreator.cells) {
                if (cellState.motorPercent <= 0) {
                    continue;
                }

                const cellLeft = cellState.x
                    + (cellState.element.offsetWidth - cellState.cell.offsetWidth) / 2;
                const cellTop = cellState.y;
                const overlaps = cellLeft < nutrient.x + nutrient.diameter
                    && cellLeft + cellState.cell.offsetWidth > nutrient.x
                    && cellTop < nutrient.y + nutrient.diameter
                    && cellTop + cellState.cell.offsetHeight > nutrient.y;

                if (overlaps) {
                    this.cellCreator.addNutrients(cellState, nutrient.amount);
                    nutrient.element.remove();
                    this.nutrients.splice(nutrientIndex, 1);
                    this.updateCounter();
                    break;
                }
            }
        }
    }

    updateCounter() {
        this.counter.textContent = `Nutrients: ${this.nutrients.length}/${MAX_NUTRIENTS}`;
    }
}

const nutrientSystem = new NutrientSystem(cellCreator);
cellCreator.setNutrientSystem(nutrientSystem);
