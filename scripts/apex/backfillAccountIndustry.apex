/**
 * One-time backfill: sets Account.Industry on the 60 Account-subject
 * Financial Spreading test Accounts (Business/Leveraged_Buyout/
 * Asset_Based_Lending, 20 each) created by this session's load scripts.
 * None of them had Industry set at creation time -- needed as the
 * grouping dimension for the new portfolio-by-industry Report/Dashboard.
 *
 * Industry is hand-assigned per company name (not randomized), picked
 * from the real Account.Industry picklist values confirmed via
 * `sf sobject describe --sobject Account`.
 *
 * Safe to re-run: it's a plain UPDATE with the same target values every time.
 *
 * Run: sf apex run --file scripts/apex/backfillAccountIndustry.apex --target-org my-org
 */

Map<String, String> industryByName = new Map<String, String>{
    // Business spreads
    'Meridian Manufacturing Corp' => 'Manufacturing',
    'Summit Industries Inc' => 'Manufacturing',
    'Harbor Logistics Group' => 'Transportation',
    'Cascade Supply Co' => 'Retail',
    'Pinnacle Holdings LLC' => 'Financial Services',
    'Atlas Technologies Inc' => 'Technology',
    'Granite Distribution Co' => 'Retail',
    'Vanguard Fabrication Inc' => 'Manufacturing',
    'Keystone Packaging Corp' => 'Manufacturing',
    'Lighthouse Materials Group' => 'Construction',
    'Northbridge Foods Inc' => 'Food & Beverage',
    'Sterling Equipment Co' => 'Machinery',
    'Beacon Components Inc' => 'Electronics',
    'Cornerstone Systems Corp' => 'Technology',
    'Redwood Products LLC' => 'Manufacturing',
    'Horizon Enterprises Inc' => 'Financial Services',
    'Ironwood Works Inc' => 'Manufacturing',
    'Crestline Partners LLC' => 'Financial Services',
    'Fairview Group Inc' => 'Financial Services',
    'Westgate Co' => 'Retail',

    // Leveraged Buyout spreads
    'Apex Industrial Group' => 'Manufacturing',
    'Catalyst Holdings Corp' => 'Financial Services',
    'Forge Manufacturing Inc' => 'Manufacturing',
    'Vector Brands Inc' => 'Retail',
    'Nexus Services Group' => 'Consulting',
    'Trident Solutions Corp' => 'Technology',
    'Zenith Products Inc' => 'Manufacturing',
    'Quantum Industries LLC' => 'Manufacturing',
    'Pioneer Enterprises Corp' => 'Energy',
    'Momentum Partners Inc' => 'Financial Services',
    'Anchor Industrial Group' => 'Manufacturing',
    'Compass Holdings Corp' => 'Financial Services',
    'Ridgeback Manufacturing Inc' => 'Manufacturing',
    'Pinehurst Brands Inc' => 'Retail',
    'Ironclad Services Group' => 'Consulting',
    'Blueprint Solutions Corp' => 'Technology',
    'Lanterne Products Inc' => 'Manufacturing',
    'Outpost Industries LLC' => 'Manufacturing',
    'Signal Enterprises Corp' => 'Telecommunications',
    'Bedrock Partners Inc' => 'Financial Services',

    // Asset-Based Lending spreads
    'Tidewater Textiles Inc' => 'Apparel',
    'Briarcliff Hardware Co' => 'Retail',
    'Caldwell Wholesale Corp' => 'Retail',
    'Driftwood Plastics LLC' => 'Chemicals',
    'Enderby Apparel Group' => 'Apparel',
    'Fenwick Electronics Inc' => 'Electronics',
    'Garrison Chemical Co' => 'Chemicals',
    'Halden Steel Corp' => 'Manufacturing',
    'Ivorygate Lumber Inc' => 'Construction',
    'Juniper Foodservice Group' => 'Food & Beverage',
    'Kestrel Auto Parts Inc' => 'Manufacturing',
    'Larkspur Building Supply Co' => 'Construction',
    'Mapleton Furniture Corp' => 'Manufacturing',
    'Norwood Printing Inc' => 'Manufacturing',
    'Oberlin Tool & Die Co' => 'Machinery',
    'Pembroke Beverage Group' => 'Food & Beverage',
    'Quarrystone Paper Products Inc' => 'Manufacturing',
    'Rutledge Rubber Corp' => 'Chemicals',
    'Shaleford Glass Inc' => 'Manufacturing',
    'Thornbury Metals Co' => 'Manufacturing'
};

List<Account> accountsToUpdate = [SELECT Id, Name FROM Account WHERE Name IN :industryByName.keySet()];
System.debug('Matched ' + accountsToUpdate.size() + ' of ' + industryByName.size() + ' expected accounts.');

for (Account acc : accountsToUpdate) {
    acc.Industry = industryByName.get(acc.Name);
}

update accountsToUpdate;
System.debug('Updated Industry on ' + accountsToUpdate.size() + ' accounts.');

// Self-check: confirm no null Industry remains among the targeted accounts.
List<Account> stillNull = [SELECT Id, Name FROM Account WHERE Name IN :industryByName.keySet() AND Industry = null];
System.debug('Accounts still missing Industry after update: ' + stillNull.size());
for (Account acc : stillNull) {
    System.debug('  MISSING: ' + acc.Name);
}
