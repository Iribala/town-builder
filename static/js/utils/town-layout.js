export const TOWN_CATEGORIES = [
    'buildings',
    'vehicles',
    'trees',
    'props',
    'street',
    'park',
    'terrain',
    'roads'
];

export function normalizeTownItems(rawData) {
    if (!rawData) {
        return [];
    }

    if (Array.isArray(rawData)) {
        return rawData;
    }

    if (typeof rawData === 'object') {
        const items = [];
        for (const category of TOWN_CATEGORIES) {
            const categoryItems = rawData[category] || [];
            for (const item of categoryItems) {
                items.push({
                    category,
                    modelName: item.model || item.modelName,
                    position: item.position,
                    rotation: item.rotation,
                    scale: item.scale,
                    id: item.id
                });
            }
        }
        return items;
    }

    return [];
}

let nextClientIdentity = 0;

/**
 * Give each local object a stable per-session key so a save response can be
 * matched back to it even if an SSE snapshot reorders the scene meanwhile.
 */
export function ensureClientIdentity(object) {
    if (!object.userData) object.userData = {};
    if (!object.userData.clientId) {
        nextClientIdentity += 1;
        object.userData.clientId = `local-${nextClientIdentity}`;
    }
    return object.userData.clientId;
}

function vectorToArray(value, fallback) {
    if (value && typeof value.toArray === 'function') {
        return value.toArray();
    }
    if (!value) return [fallback, fallback, fallback];
    return [
        typeof value.x === 'number' ? value.x : fallback,
        typeof value.y === 'number' ? value.y : fallback,
        typeof value.z === 'number' ? value.z : fallback
    ];
}

/** Build the save payload while preserving server and client identities. */
export function buildSaveItems(objects) {
    return objects.map(obj => {
        const item = {
            client_id: ensureClientIdentity(obj),
            category: obj.userData.category,
            modelName: obj.userData.modelName,
            position: vectorToArray(obj.position, 0),
            rotation: vectorToArray(obj.rotation, 0),
            scale: vectorToArray(obj.scale, 1)
        };
        if (obj.userData.id) item.id = obj.userData.id;
        return item;
    });
}

/** Apply the server's `{client_id, id}` mappings after a successful save. */
export function applySavedObjectIds(objects, mappings) {
    if (!Array.isArray(mappings)) return;
    const idsByClient = new Map();
    for (const mapping of mappings) {
        if (mapping && typeof mapping.client_id === 'string' && typeof mapping.id === 'string') {
            idsByClient.set(mapping.client_id, mapping.id);
        }
    }
    for (const obj of objects) {
        const clientId = obj.userData && obj.userData.clientId;
        if (clientId && idsByClient.has(clientId)) {
            obj.userData.id = idsByClient.get(clientId);
        }
    }
}

export function applyTransformToObject(object, item) {
    if (!object || !item) {
        return;
    }

    if (item.position) {
        if (Array.isArray(item.position)) {
            object.position.fromArray(item.position);
        } else if (typeof item.position === 'object') {
            object.position.set(item.position.x || 0, item.position.y || 0, item.position.z || 0);
        }
    }

    if (item.rotation) {
        if (Array.isArray(item.rotation)) {
            object.rotation.set(item.rotation[0] || 0, item.rotation[1] || 0, item.rotation[2] || 0);
        } else if (typeof item.rotation === 'object') {
            object.rotation.set(item.rotation.x || 0, item.rotation.y || 0, item.rotation.z || 0);
        }
    }

    if (item.scale) {
        if (Array.isArray(item.scale)) {
            object.scale.fromArray(item.scale);
        } else if (typeof item.scale === 'object') {
            object.scale.set(item.scale.x || 1, item.scale.y || 1, item.scale.z || 1);
        }
    }

    if (item.id) {
        object.userData.id = item.id;
    }
}

export async function loadItemsWithConcurrency(items, loadItem, options = {}) {
    const concurrency = options.concurrency || 8;
    const onError = options.onError || (() => {});
    const workers = [];
    let index = 0;

    async function runWorker() {
        while (index < items.length) {
            const currentIndex = index;
            index += 1;
            const item = items[currentIndex];
            try {
                await loadItem(item, currentIndex);
            } catch (error) {
                onError(error, item);
            }
        }
    }

    const workerCount = Math.min(concurrency, items.length);
    for (let i = 0; i < workerCount; i += 1) {
        workers.push(runWorker());
    }
    await Promise.all(workers);
}

