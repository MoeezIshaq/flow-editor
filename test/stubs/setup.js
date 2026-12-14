if (typeof globalThis.structuredClone === 'undefined') globalThis.structuredClone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
