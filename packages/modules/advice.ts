const advice:Record<string,string>={
 Roads:'Inspect surface damage and drainage. Estimate patch area and coordinate a road crew.',
 'Water supply':'Identify the source of the leak and coordinate repairs with the water utility.',
 Sanitation:'Confirm waste volume and schedule collection with a sanitation crew.',
 Streetlights:'Refer the fixture location to the lighting utility and verify illumination after service.',
 Sewerage:'Request a drainage inspection and verify flow after service.',
 Parks:'Inspect the reported feature and schedule municipal maintenance.',
 Traffic:'Refer the reported junction to the traffic department.',
 Electricity:'Refer the reported location to the electricity utility.',
 'Public buildings':'Request a facilities inspection and record the affected service.'
}
export const recommendation=(category:string)=>advice[category]??'Confirm ownership and arrange a site inspection.'
