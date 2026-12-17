// A tiny in-memory stand-in for Firestore, covering only the calls this app
// makes. It lets the tests run without a Firebase account or the emulator.
let counter = 0;

function matches(actual, op, expected) {
  switch (op) {
    case '==': return actual === expected;
    case '>=': return actual >= expected;
    case '<=': return actual <= expected;
    case '>': return actual > expected;
    case '<': return actual < expected;
    default: throw new Error(`fakeDb: unsupported operator ${op}`);
  }
}

export function createFakeDb() {
  const data = new Map(); // "tenants/abc" -> { ... }, "tenants/abc/events/xyz" -> { ... }

  function snapshot(path, exists) {
    return {
      id: path.split('/').pop(),
      exists,
      ref: docRef(path),
      data: () => (exists ? structuredClone(data.get(path)) : undefined),
    };
  }

  function docRef(path) {
    return {
      id: path.split('/').pop(),
      path,
      collection: (name) => collectionRef(`${path}/${name}`),
      get: async () => snapshot(path, data.has(path)),
      set: async (obj) => { data.set(path, structuredClone(obj)); },
      update: async (obj) => {
        if (!data.has(path)) throw new Error(`fakeDb: ${path} does not exist`);
        data.set(path, { ...data.get(path), ...structuredClone(obj) });
      },
      delete: async () => { data.delete(path); },
    };
  }

  function query(path, filters) {
    return {
      where: (field, op, value) => query(path, [...filters, { field, op, value }]),
      get: async () => {
        const depth = path.split('/').length + 1;
        const docs = [...data.entries()]
          .filter(([p]) => p.startsWith(`${path}/`) && p.split('/').length === depth)
          .filter(([, value]) => filters.every((f) => matches(value[f.field], f.op, f.value)))
          .map(([p]) => snapshot(p, true));
        return { docs, empty: docs.length === 0, size: docs.length };
      },
    };
  }

  function collectionRef(path) {
    return {
      ...query(path, []),
      doc: (id) => docRef(`${path}/${id}`),
      add: async (obj) => {
        counter += 1;
        const id = `fake${String(counter).padStart(6, '0')}`;
        data.set(`${path}/${id}`, structuredClone(obj));
        return docRef(`${path}/${id}`);
      },
    };
  }

  return {
    collection: collectionRef,
    batch() {
      const ops = [];
      return {
        delete: (ref) => { ops.push(() => data.delete(ref.path)); },
        update: (ref, obj) => { ops.push(() => data.set(ref.path, { ...data.get(ref.path), ...obj })); },
        commit: async () => { ops.forEach((op) => op()); },
      };
    },
  };
}
