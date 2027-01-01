import standard from './maintenance.json'
export const maintenance = standard
export const maintenanceBrief = [
  standard.name + ' v' + standard.version + ' · shared by all roles',
  ...standard.steps,
].join('\n')
