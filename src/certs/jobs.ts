// How a job is called where nobody has named it.

/** The name of a job nobody has named: where it is, or who it is for. */
export const jobName = (client: string, address: string): string => address.split('\n')[0].trim() || client.trim() || UNNAMED
export const UNNAMED = 'Certificates'
