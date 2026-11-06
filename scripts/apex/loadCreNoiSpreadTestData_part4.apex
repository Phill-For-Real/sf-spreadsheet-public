/**
 * One-time bulk test-data loader -- CRE_NOI, chunk part4 (5 spreads x 3 periods).
 * NOT idempotent. REV_GPR is detail-aggregated (written as 3
 * Financial_Detail_Item__c Rent_Roll_Tenant rows per period, never a plain
 * line value). LT_DEBT/FIXED_ASSETS are written even though no Balance
 * Sheet grid renders for a Location subject, so KeyRatios' 4 CRE-specific
 * ratios resolve (cross-statement references only need a value to exist
 * for that code+period, not a visible grid).
 * Run: sf apex run --file scripts/apex/loadCreNoiSpreadTestData_part4.apex --target-org my-org
 */
// Shared parse helpers -- decode one "CODE:VAL,CODE:VAL,..." period string into Financial_Line_Value__c rows for a given period Id.
Map<String, Decimal> parsePeriodCodes(String periodStr) {
    Map<String, Decimal> result = new Map<String, Decimal>();
    for (String pair : periodStr.split(',')) {
        if (String.isBlank(pair)) continue;
        List<String> kv = pair.split(':', 2);
        String code = kv[0];
        Decimal val = (kv.size() > 1 && String.isNotBlank(kv[1])) ? Decimal.valueOf(kv[1]) : null;
        result.put(code, val);
    }
    return result;
}


List<String> SUBJECT_DATA = new List<String>{
    'Crestwood Square|Crestwood Square - CRE Rent Roll & NOI|REV_REIMB:781959.05,REV_OTHER:97744.88,VAC_CREDIT:325816.27,CONCESS:65163.25,EXP_TAX:1005224.64,EXP_INS:287207.04,EXP_UTIL:574414.08,EXP_MAINT:430810.56,EXP_MGMT:430810.56,EXP_GA:143603.52,CAP_REPLACE:165319.17,CAP_TI:123989.38,CAP_LC:61994.69,CAP_EX:61994.69,REV_GROSS:7396029.31,EGI:7005049.78,TOTAL_OPEX:2872070.41,NOI:4132979.37,TOTAL_CAP:413297.94,NCF:3719681.44,LT_DEBT:31792149.02,FIXED_ASSETS:82659587.45,CRE_DSCR:0.13,DEBT_YIELD:0.13,CAP_RATE:0.05,OER:0.41;REV_REIMB:821057.0,REV_OTHER:102632.12,VAC_CREDIT:342107.08,CONCESS:68421.42,EXP_TAX:1055485.88,EXP_INS:301567.39,EXP_UTIL:603134.79,EXP_MAINT:452351.09,EXP_MGMT:452351.09,EXP_GA:150783.7,CAP_REPLACE:173585.13,CAP_TI:130188.85,CAP_LC:65094.43,CAP_EX:65094.43,REV_GROSS:7765830.77,EGI:7355302.27,TOTAL_OPEX:3015673.93,NOI:4339628.34,TOTAL_CAP:433962.83,NCF:3905665.51,LT_DEBT:33381756.47,FIXED_ASSETS:86792566.82,CRE_DSCR:0.13,DEBT_YIELD:0.13,CAP_RATE:0.05,OER:0.41;REV_REIMB:862109.85,REV_OTHER:107763.73,VAC_CREDIT:359212.44,CONCESS:71842.49,EXP_TAX:1108260.17,EXP_INS:316645.76,EXP_UTIL:633291.53,EXP_MAINT:474968.64,EXP_MGMT:474968.64,EXP_GA:158322.88,CAP_REPLACE:182264.39,CAP_TI:136698.29,CAP_LC:68349.15,CAP_EX:68349.15,REV_GROSS:8154122.31,EGI:7723067.39,TOTAL_OPEX:3166457.63,NOI:4556609.76,TOTAL_CAP:455660.98,NCF:4100948.78,LT_DEBT:35050844.29,FIXED_ASSETS:91132195.16,CRE_DSCR:0.13,DEBT_YIELD:0.13,CAP_RATE:0.05,OER:0.41|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 115^2932346.42^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 215^2150387.38^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 315^1433591.58^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 115^3078963.74^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 215^2257906.74^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 315^1505271.16^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 115^3232911.93^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 215^2370802.08^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 315^1580534.72^Suite 300^5,200 sq ft^2027-09-30',
    'Bayview Pavilion|Bayview Pavilion - CRE Rent Roll & NOI|REV_REIMB:922711.67,REV_OTHER:115338.96,VAC_CREDIT:384463.2,CONCESS:76892.64,EXP_TAX:925787.38,EXP_INS:264510.68,EXP_UTIL:529021.36,EXP_MAINT:396766.02,EXP_MGMT:396766.02,EXP_GA:132255.34,CAP_REPLACE:224834.08,CAP_TI:168625.56,CAP_LC:84312.78,CAP_EX:84312.78,REV_GROSS:8727314.58,EGI:8265958.74,TOTAL_OPEX:2645106.8,NOI:5620851.95,TOTAL_CAP:562085.19,NCF:5058766.75,LT_DEBT:56208519.46,FIXED_ASSETS:93680865.77,CRE_DSCR:0.1,DEBT_YIELD:0.1,CAP_RATE:0.06,OER:0.32;REV_REIMB:968847.26,REV_OTHER:121105.91,VAC_CREDIT:403686.36,CONCESS:80737.27,EXP_TAX:972076.75,EXP_INS:277736.21,EXP_UTIL:555472.43,EXP_MAINT:416604.32,EXP_MGMT:416604.32,EXP_GA:138868.11,CAP_REPLACE:236075.78,CAP_TI:177056.84,CAP_LC:88528.42,CAP_EX:88528.42,REV_GROSS:9163680.31,EGI:8679256.68,TOTAL_OPEX:2777362.14,NOI:5901894.54,TOTAL_CAP:590189.45,NCF:5311705.09,LT_DEBT:59018945.44,FIXED_ASSETS:98364909.06,CRE_DSCR:0.1,DEBT_YIELD:0.1,CAP_RATE:0.06,OER:0.32;REV_REIMB:1017289.62,REV_OTHER:127161.2,VAC_CREDIT:423870.68,CONCESS:84774.14,EXP_TAX:1020680.59,EXP_INS:291623.02,EXP_UTIL:583246.05,EXP_MAINT:437434.54,EXP_MGMT:437434.54,EXP_GA:145811.51,CAP_REPLACE:247879.57,CAP_TI:185909.68,CAP_LC:92954.84,CAP_EX:92954.84,REV_GROSS:9621864.33,EGI:9113219.52,TOTAL_OPEX:2916230.25,NOI:6196989.27,TOTAL_CAP:619698.93,NCF:5577290.34,LT_DEBT:61969892.71,FIXED_ASSETS:103283154.52,CRE_DSCR:0.1,DEBT_YIELD:0.1,CAP_RATE:0.06,OER:0.32|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 116^3460168.78^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 216^2537457.1^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 316^1691638.07^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 116^3633177.22^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 216^2664329.96^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 316^1776219.97^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 116^3814836.08^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 216^2797546.46^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 316^1865030.97^Suite 300^5,200 sq ft^2027-09-30',
    'Northgate Centre|Northgate Centre - CRE Rent Roll & NOI|REV_REIMB:1088799.78,REV_OTHER:136099.97,VAC_CREDIT:453666.57,CONCESS:90733.31,EXP_TAX:1194844.34,EXP_INS:341384.1,EXP_UTIL:682768.19,EXP_MAINT:512076.14,EXP_MGMT:512076.14,EXP_GA:170692.05,CAP_REPLACE:253599.61,CAP_TI:190199.71,CAP_LC:95099.86,CAP_EX:95099.86,REV_GROSS:10298231.21,EGI:9753831.32,TOTAL_OPEX:3413840.96,NOI:6339990.36,TOTAL_CAP:633999.04,NCF:5705991.32,LT_DEBT:57636275.97,FIXED_ASSETS:90571290.82,CRE_DSCR:0.11,DEBT_YIELD:0.11,CAP_RATE:0.07,OER:0.35;REV_REIMB:1143239.76,REV_OTHER:142904.97,VAC_CREDIT:476349.9,CONCESS:95269.98,EXP_TAX:1254586.55,EXP_INS:358453.3,EXP_UTIL:716906.6,EXP_MAINT:537679.95,EXP_MGMT:537679.95,EXP_GA:179226.65,CAP_REPLACE:266279.6,CAP_TI:199709.7,CAP_LC:99854.85,CAP_EX:99854.85,REV_GROSS:10813142.77,EGI:10241522.88,TOTAL_OPEX:3584533.01,NOI:6656989.88,TOTAL_CAP:665698.99,NCF:5991290.89,LT_DEBT:60518089.77,FIXED_ASSETS:95099855.36,CRE_DSCR:0.11,DEBT_YIELD:0.11,CAP_RATE:0.07,OER:0.35;REV_REIMB:1200401.75,REV_OTHER:150050.22,VAC_CREDIT:500167.4,CONCESS:100033.48,EXP_TAX:1317315.88,EXP_INS:376375.97,EXP_UTIL:752751.93,EXP_MAINT:564563.95,EXP_MGMT:564563.95,EXP_GA:188187.98,CAP_REPLACE:279593.57,CAP_TI:209695.18,CAP_LC:104847.59,CAP_EX:104847.59,REV_GROSS:11353799.9,EGI:10753599.03,TOTAL_OPEX:3763759.66,NOI:6989839.37,TOTAL_CAP:698983.94,NCF:6290855.43,LT_DEBT:63543994.26,FIXED_ASSETS:99854848.13,CRE_DSCR:0.11,DEBT_YIELD:0.11,CAP_RATE:0.07,OER:0.35|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 117^4082999.16^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 217^2994199.38^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 317^1996132.92^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 117^4287149.11^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 217^3143909.35^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 317^2095939.57^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 117^4501506.57^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 217^3301104.82^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 317^2200736.55^Suite 300^5,200 sq ft^2027-09-30',
    'Silverleaf Exchange|Silverleaf Exchange - CRE Rent Roll & NOI|REV_REIMB:1284783.73,REV_OTHER:160597.97,VAC_CREDIT:535326.56,CONCESS:107065.31,EXP_TAX:1530766.29,EXP_INS:437361.8,EXP_UTIL:874723.59,EXP_MAINT:656042.69,EXP_MGMT:656042.69,EXP_GA:218680.9,CAP_REPLACE:285436.12,CAP_TI:214077.09,CAP_LC:107038.54,CAP_EX:107038.54,REV_GROSS:12151912.82,EGI:11509520.96,TOTAL_OPEX:4373617.96,NOI:7135902.99,TOTAL_CAP:713590.3,NCF:6422312.69,LT_DEBT:59465858.27,FIXED_ASSETS:142718059.86,CRE_DSCR:0.12,DEBT_YIELD:0.12,CAP_RATE:0.05,OER:0.38;REV_REIMB:1349022.92,REV_OTHER:168627.87,VAC_CREDIT:562092.88,CONCESS:112418.58,EXP_TAX:1607304.6,EXP_INS:459229.89,EXP_UTIL:918459.77,EXP_MAINT:688844.83,EXP_MGMT:688844.83,EXP_GA:229614.94,CAP_REPLACE:299707.93,CAP_TI:224780.94,CAP_LC:112390.47,CAP_EX:112390.47,REV_GROSS:12759508.46,EGI:12084997.0,TOTAL_OPEX:4592298.86,NOI:7492698.14,TOTAL_CAP:749269.81,NCF:6743428.33,LT_DEBT:62439151.19,FIXED_ASSETS:149853962.85,CRE_DSCR:0.12,DEBT_YIELD:0.12,CAP_RATE:0.05,OER:0.38;REV_REIMB:1416474.07,REV_OTHER:177059.26,VAC_CREDIT:590197.53,CONCESS:118039.51,EXP_TAX:1687669.83,EXP_INS:482191.38,EXP_UTIL:964382.76,EXP_MAINT:723287.07,EXP_MGMT:723287.07,EXP_GA:241095.69,CAP_REPLACE:314693.32,CAP_TI:236019.99,CAP_LC:118010.0,CAP_EX:118010.0,REV_GROSS:13397483.89,EGI:12689246.85,TOTAL_OPEX:4821913.8,NOI:7867333.05,TOTAL_CAP:786733.3,NCF:7080599.74,LT_DEBT:65561108.75,FIXED_ASSETS:157346660.99,CRE_DSCR:0.12,DEBT_YIELD:0.12,CAP_RATE:0.05,OER:0.38|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 118^4817939.0^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 218^3533155.27^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 318^2355436.85^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 118^5058835.96^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 218^3709813.03^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 318^2473208.69^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 118^5311777.75^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 218^3895303.69^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 318^2596869.12^Suite 300^5,200 sq ft^2027-09-30',
    'Eastbrook Crossing|Eastbrook Crossing - CRE Rent Roll & NOI|REV_REIMB:1516044.81,REV_OTHER:189505.6,VAC_CREDIT:631685.34,CONCESS:126337.07,EXP_TAX:1948907.18,EXP_INS:556830.62,EXP_UTIL:1113661.25,EXP_MAINT:835245.94,EXP_MGMT:835245.94,EXP_GA:278415.31,CAP_REPLACE:320517.14,CAP_TI:240387.85,CAP_LC:120193.93,CAP_EX:120193.93,REV_GROSS:14339257.13,EGI:13581234.73,TOTAL_OPEX:5568306.24,NOI:8012928.49,TOTAL_CAP:801292.85,NCF:7211635.64,LT_DEBT:61637911.46,FIXED_ASSETS:133548808.16,CRE_DSCR:0.13,DEBT_YIELD:0.13,CAP_RATE:0.06,OER:0.41;REV_REIMB:1591847.05,REV_OTHER:198980.88,VAC_CREDIT:663269.6,CONCESS:132653.92,EXP_TAX:2046352.54,EXP_INS:584672.16,EXP_UTIL:1169344.31,EXP_MAINT:877008.23,EXP_MGMT:877008.23,EXP_GA:292336.08,CAP_REPLACE:336543.0,CAP_TI:252407.25,CAP_LC:126203.62,CAP_EX:126203.62,REV_GROSS:15056219.99,EGI:14260296.46,TOTAL_OPEX:5846721.55,NOI:8413574.91,TOTAL_CAP:841357.49,NCF:7572217.42,LT_DEBT:64719807.03,FIXED_ASSETS:140226248.57,CRE_DSCR:0.13,DEBT_YIELD:0.13,CAP_RATE:0.06,OER:0.41;REV_REIMB:1671439.4,REV_OTHER:208929.92,VAC_CREDIT:696433.08,CONCESS:139286.62,EXP_TAX:2148670.17,EXP_INS:613905.76,EXP_UTIL:1227811.53,EXP_MAINT:920858.64,EXP_MGMT:920858.64,EXP_GA:306952.88,CAP_REPLACE:353370.15,CAP_TI:265027.61,CAP_LC:132513.8,CAP_EX:132513.8,REV_GROSS:15809030.99,EGI:14973311.29,TOTAL_OPEX:6139057.63,NOI:8834253.66,TOTAL_CAP:883425.37,NCF:7950828.29,LT_DEBT:67955797.38,FIXED_ASSETS:147237561.0,CRE_DSCR:0.13,DEBT_YIELD:0.13,CAP_RATE:0.06,OER:0.41|Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 119^5685168.03^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 219^4169123.22^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 319^2779415.48^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 119^5969426.43^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 219^4377579.38^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 319^2918386.25^Suite 300^5,200 sq ft^2027-09-30;Rent_Roll_Tenant^REV_GPR^Tenant A - Suite 119^6267897.75^Suite 100^12,000 sq ft^2029-06-30~Rent_Roll_Tenant^REV_GPR^Tenant B - Suite 219^4596458.35^Suite 200^8,500 sq ft^2028-03-31~Rent_Roll_Tenant^REV_GPR^Tenant C - Suite 319^3064305.57^Suite 300^5,200 sq ft^2027-09-30'
};

List<Schema.Location> locationsToInsert = new List<Schema.Location>();
List<String> labels = new List<String>();
List<List<String>> periodStrsPerSubject = new List<List<String>>();
List<List<String>> detailStrsPerSubject = new List<List<String>>();
for (String line : SUBJECT_DATA) {
    List<String> parts = line.split('\\|', 4);
    locationsToInsert.add(new Schema.Location(Name = parts[0]));
    labels.add(parts[1]);
    periodStrsPerSubject.add(parts[2].split(';'));
    detailStrsPerSubject.add(parts[3].split(';'));
}
insert locationsToInsert;
System.debug('Inserted ' + locationsToInsert.size() + ' CRE NOI locations.');

List<Financial_Spread__c> spreadsToInsert = new List<Financial_Spread__c>();
for (Integer i = 0; i < locationsToInsert.size(); i++) {
    spreadsToInsert.add(new Financial_Spread__c(Location__c = locationsToInsert[i].Id, Spread_Label__c = labels[i], Statement_Category__c = 'CRE_NOI', Status__c = 'Draft'));
}
insert spreadsToInsert;
System.debug('Inserted ' + spreadsToInsert.size() + ' CRE NOI spreads.');

List<String> periodLabels = new List<String>{'FY2024', 'FY2025', 'FY2026'};
List<Date> periodDates = new List<Date>{Date.valueOf('2024-12-31'), Date.valueOf('2025-12-31'), Date.valueOf('2026-12-31')};
List<Financial_Period__c> periodsToInsert = new List<Financial_Period__c>();
for (Integer s = 0; s < spreadsToInsert.size(); s++) {
    for (Integer p = 0; p < 3; p++) {
        periodsToInsert.add(new Financial_Period__c(Financial_Spread__c = spreadsToInsert[s].Id, Period_Label__c = periodLabels[p], Period_End_Date__c = periodDates[p], Period_Type__c = 'Historical', Sequence__c = p + 1, Scenario__c = 'Base'));
    }
}
insert periodsToInsert;
System.debug('Inserted ' + periodsToInsert.size() + ' CRE NOI periods.');

List<Financial_Line_Value__c> valuesToInsert = new List<Financial_Line_Value__c>();
for (Integer s = 0; s < periodStrsPerSubject.size(); s++) {
    for (Integer p = 0; p < 3; p++) {
        Id periodId = periodsToInsert[s * 3 + p].Id;
        Map<String, Decimal> codes = parsePeriodCodes(periodStrsPerSubject[s][p]);
        for (String code : codes.keySet()) {
            valuesToInsert.add(new Financial_Line_Value__c(Financial_Period__c = periodId, Line_Item_Code__c = code, Value__c = codes.get(code)));
        }
    }
}
insert valuesToInsert;  // well under Apex's 10,000-row-per-DML-statement limit for every category at this scale
System.debug('Inserted ' + valuesToInsert.size() + ' CRE NOI line values.');

List<Financial_Detail_Item__c> detailItemsToInsert = new List<Financial_Detail_Item__c>();
for (Integer s = 0; s < detailStrsPerSubject.size(); s++) {
    for (Integer p = 0; p < 3; p++) {
        Id periodId = periodsToInsert[s * 3 + p].Id;
        String periodItemsStr = detailStrsPerSubject[s][p];
        if (String.isBlank(periodItemsStr)) continue;
        for (String itemStr : periodItemsStr.split('~')) {
            List<String> f = itemStr.split('\\^');
            detailItemsToInsert.add(new Financial_Detail_Item__c(
                Financial_Period__c = periodId, Detail_Type__c = f[0], Target_Line_Item_Code__c = f[1],
                Item_Name__c = f[2], Amount__c = Decimal.valueOf(f[3]),
                Detail_1__c = (f.size() > 4 && String.isNotBlank(f[4])) ? f[4] : null,
                Detail_2__c = (f.size() > 5 && String.isNotBlank(f[5])) ? f[5] : null,
                Detail_3__c = (f.size() > 6 && String.isNotBlank(f[6])) ? f[6] : null));
        }
    }
}
insert detailItemsToInsert;
System.debug('Inserted ' + detailItemsToInsert.size() + ' CRE NOI tenant detail items.');

List<Financial_Line_Value__c> checkRows = [SELECT Line_Item_Code__c, Value__c FROM Financial_Line_Value__c WHERE Financial_Period__c = :periodsToInsert[2].Id AND Line_Item_Code__c IN ('NOI','CAP_RATE','DEBT_YIELD','OER')];
for (Financial_Line_Value__c r : checkRows) { System.debug('CHECK ' + r.Line_Item_Code__c + ' = ' + r.Value__c); }