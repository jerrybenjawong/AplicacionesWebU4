// Ejecutar como administrador Atlas; crea únicamente un rol DML para la colección.
// mongosh "$MIGRATION_MONGODB_URI" --file db/least_privilege.js
const catalog = db.getSiblingDB('catalogo');
const roleName = 'catalogAppRole';
const grants = [{
  resource: { db: 'catalogo', collection: 'products' },
  actions: ['find', 'insert', 'update', 'remove'],
}];

if (catalog.getRole(roleName)) {
  catalog.updateRole(roleName, { privileges: grants, roles: [] });
} else {
  catalog.createRole({ role: roleName, privileges: grants, roles: [] });
}
print('Rol catalogAppRole limitado a find, insert, update y remove en catalogo.products.');
print('En Atlas Database Access, crea el usuario catalog_app y asígnale solo catalogAppRole.');
