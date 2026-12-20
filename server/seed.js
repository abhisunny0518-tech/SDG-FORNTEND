/* SDG Knowledge Hub - demonstration seed data
   NOTE: All records below are DEMONSTRATION / SAMPLE data created for this project.
   Figures, costs and outcomes are illustrative and must not be cited as official statistics. */

const { hashPassword } = require('./db');

const DEMO_NOTE = 'Demonstration data';

async function seed(db) {
  const now = new Date().toISOString();

  /* ------------------------------------------------------------- users */
  const users = [
    ['System Administrator', 'admin@sdghub.in', 'Admin@123', 'admin', 'Delhi', 'SDG Knowledge Hub - National Secretariat', 'Administrator account for the demo portal.'],
    ['Ananya Rao', 'contributor@sdghub.in', 'Contrib@123', 'contributor', 'Karnataka', 'Department of Rural Development, Government of Karnataka', 'Contributor account used to submit demo solutions.'],
    ['Vikram Singh', 'researcher@sdghub.in', 'User@1234', 'user', 'Uttar Pradesh', 'Centre for Sustainable Development Studies', 'General user / researcher account.']
  ];
  const insertUser = db.prepare('INSERT INTO users (name,email,password,salt,role,state,organisation,bio,created_at) VALUES (?,?,?,?,?,?,?,?,?)');
  for (const [name, email, pass, role, state, org, bio] of users) {
    const { salt, hash } = hashPassword(pass);
    await insertUser.run(name, email, hash, salt, role, state, org, bio, now);
  }

  /* -------------------------------------------------------- solutions */
  // [title, state, district, dept, sdg, sector, year, duration, beneficiaries, cost, tags, image, outcomes, methodology, challenges, technologies, results, lessons, recommendations, status, featured]
  const S = [
    ["Jal Jeevan Mission - Har Ghar Water Connections", "Himachal Pradesh", "Shimla", "Department of Public Health Engineering", 6, "Water", 2019, "2019 - 2024", 1200000, 485000000, "tap water,rural,household connections,JJM", "water.jpg",
      "Rural household tap water coverage rose from 62% to 97% in the district, reducing waterborne disease incidence by 41%.",
      "Village Water and Sanitation Committees were formed in every gram panchayat, followed by source strengthening, piped distribution networks and real-time quality monitoring through mobile reporting.",
      "Difficult hill terrain, seasonal springs drying up and scattered habitations raised per-connection costs.",
      "Solar-powered pumping, chlorination units, IoT flow meters, mobile-based MIS",
      "1.19 million rural household connections created; 4,850 water quality tests automated per year.",
      "Community ownership through village committees is the single biggest success factor.",
      "States with spring-fed sources should pair network expansion with catchment protection and aquifer recharge.", "published", 1],

    ["Kerala Food Security Card and Community Kitchen Network", "Kerala", "Thiruvananthapuram", "Department of Food and Civil Supplies", 2, "Food & Nutrition", 2020, "2020 - 2023", 3400000, 212000000, "food security,community kitchen,ration", "food.jpg",
      "Universal food security coverage maintained with 3.4 million cards; 1,060 community kitchens served 14.6 million meals during pandemic relief.",
      "Digitised ration shops, doorstep delivery for elderly and disabled beneficiaries, and a network of community kitchens run by Kudumbashree neighbourhood groups.",
      "Supply chain disruption during lockdowns and last-mile delivery to remote islands and hill hamlets.",
      "Aadhaar-seeded beneficiary database, GPS-tracked delivery vehicles, Kudumbashree enterprise app",
      "Leakage in public distribution reduced to under 2%; delivery within 24 hours in 94% of cases.",
      "Women's self-help groups can operate logistics at scale when given advance funds.",
      "States should integrate community kitchens with existing SHG networks instead of building parallel structures.", "published", 1],

    ["Mukhyamantri Gram Sadak Yojana - All-Weather Rural Roads", "Madhya Pradesh", "Guna", "Panchayat & Rural Development Department", 9, "Rural Development", 2018, "2018 - 2024", 2100000, 1340000000, "rural roads,connectivity,mobility", "road.jpg",
      "2,740 km of rural roads connected 612 habitations, cutting average travel time to district hospitals by 58%.",
      "Geotagged asset monitoring, DBM-funded packages awarded through e-tendering, and community oversight committees for maintenance.",
      "Right-of-way disputes, monsoon washouts and contractor attrition in remote blocks.",
      "GIS road atlas, drone survey for alignment, mobile-based work measurement app",
      "96% of planned habitations now have all-weather access; 41,000 students gained shorter school commutes.",
      "Geotagging each structure ended disputes over measurement and payment.",
      "Pair road construction with routine maintenance budgets from day one.", "published", 1],

    ["Tamil Nadu Solar Water Pumping for Irrigation", "Tamil Nadu", "Thanjavur", "Directorate of Agriculture", 7, "Energy", 2020, "2020 - 2024", 185000, 940000000, "solar pumps,irrigation,renewable energy", "solar.jpg",
      "26,400 solar pumps installed, replacing 148 million litres of diesel equivalent and cutting farmer input costs by 34%.",
      "KUSUM-style capital subsidy with vendor empanelment, aggregate metering arrangements and free preventive maintenance for three years.",
      "Grid variability in tail-end feeders and disposal of end-of-life panels.",
      "PM-KUSUM pumps, net metering, remote monitoring dashboard",
      "Diesel saving of about 42 million litres per year across participating farms.",
      "Vendor empanelment with performance bonds prevented substandard installations.",
      "States should pair pump subsidies with agronomy advisory to avoid over-extraction of groundwater.", "published", 1],

    ["Odisha Cyclone Resilience - Mission Zero Casualty Framework", "Odisha", "Puri", "State Disaster Management Authority", 13, "Disaster Management", 2019, "2019 - 2025", 4600000, 760000000, "cyclone,early warning,evacuation", "cyclone.jpg",
      "During Cyclone Dana, more than 1.2 million people were evacuated in 24 hours with zero reported deaths in the state.",
      "Multi-hazard early warning dissemination, 870 storm shelters with cyclone-resistant design, and ward-level evacuation micro-plans rehearsed twice a year.",
      "Communicating warnings to migrants and fishing households that leave seasonally.",
      "Common alerting protocol, siren networks, SMS/IVR warning system, satellite phones",
      "Evacuation compliance reached 98% in the 10 most exposed coastal blocks.",
      "Repeated mock drills convert plans into muscle memory.",
      "Coastal states should invest in shelter capacity before forecast accuracy improves.", "published", 1],

    ["Gujarat Milk Cooperatives and Dairy Livelihoods", "Gujarat", "Anand", "Department of Animal Husbandry", 8, "Livelihood", 1970, "1970 - present", 3200000, 2450000000, "dairy,cooperatives,rural income", "dairy.jpg",
      "Around 3.2 million farmer members receive daily procurement payments, with average member dairy income rising 27% over five years.",
      "Village-level collection centres, fair price determination through union pricing committees, and quality-linked premium payments.",
      "Feed cost volatility and seasonal milk flush creating price dips.",
      "Chilling plants, milk quality testing labs, member mobile app for payment statements",
      "Procurement of 28.6 million litres per day; union member payouts credited within 48 hours.",
      "Transparent pricing committees sustain member trust across decades.",
      "Dairy-deficit states should build collection infrastructure before launching breed improvement.", "published", 1],

    ["Rajasthan Solar Park and Rooftop Mission", "Rajasthan", "Jaisalmer", "Energy Department", 7, "Energy", 2017, "2017 - 2024", 240000, 5600000000, "solar park,rooftop,RE energy", "solarpark.jpg",
      "6.4 GW of solar capacity commissioned on degraded commons, with 412 MW of rooftop capacity across government buildings.",
      "Single-window land allotment on wasteland, transmission corridor planning ahead of bids, and renewable purchase obligation enforcement.",
      "Land record disputes on common grazing lands and grid curtailment in peak generation months.",
      "Utility-scale PV plants, rooftop solar portals, curtailment forecasting",
      "Around 11.2 TWh of clean generation per year; 1,900 hectares of farmland saved from enclosure.",
      "Planning transmission before auctioning capacity avoids stranded generation.",
      "Solar-rich states should reserve a share of park capacity for local community ownership.", "published", 1],

    ["Andhra Pradesh Village Secretariat Service Delivery Model", "Andhra Pradesh", "Kurnool", "Department of Panchayat Raj & Rural Development", 16, "Digital Governance", 2019, "2019 - 2024", 4900000, 890000000, "governance,service delivery,doorstep", "governance.jpg",
      "195 services delivered at the doorstep through 13,000 village secretariats, with 92% of applications disposed within 15 days.",
      "A three-tier structure of volunteer, village and mandal secretariat staff, unified citizen database and time-bound service standards.",
      "Staff attrition in remote mandals and data quality in beneficiary identification.",
      "Integrated Database and Applications System, biometric authentication, tablet-based field reporting",
      "Roughly 118 million service transactions handled annually with grievance redressal in 7 days.",
      "Standardised job cards for frontline staff keep accountability visible.",
      "States should publish service-level timelines before scaling doorstep delivery.", "published", 1],

    ["Bihar Student Stipend and Digital Attendance for Girls' Education", "Bihar", "Muzaffarpur", "Education Department", 4, "Education", 2018, "2018 - 2024", 1650000, 470000000, "girls education,stipend,attendance", "education.jpg",
      "Girls' enrolment in grades 9-12 increased 23 percentage points; digital attendance cut proxy attendance cases by 87%.",
      "Direct benefit transfer of merit-cum-means stipends, biometric attendance in 9,000 schools and mentor teachers for at-risk students.",
      "Bank account dormancy for beneficiaries in unbanked panchayats.",
      "DBT portal, biometric devices, school dashboard, SMS alerts to parents",
      "Retention of girls improved from 71% to 89% between 2018 and 2024.",
      "Pairing payments with a named mentor teacher prevents dropout after the first instalment.",
      "States should synchronise scholarship calendars with the agricultural cash-flow cycle.", "published", 1],

    ["Assam Tea Garden Health and Nutrition Initiative", "Assam", "Jorhat", "Directorate of Health Services", 3, "Health", 2021, "2021 - 2025", 620000, 310000000, "nutrition,tea gardens,mobile health", "health.jpg",
      "Anaemia among tea-garden women fell from 68% to 49%; institutional deliveries rose to 86% in 42 plantations.",
      "Mobile health teams, plantation-level nutrition gardens, and community health workers embedded with labour welfare unions.",
      "Seasonal worker migration and documentation gaps for entitlements.",
      "Electronic health records, portable haemoglobin analysers, tele-consultation kit",
      "42 plantations covered; 11,800 children in supplementary nutrition.",
      "Works councils are effective conveners when given a written role in the protocol.",
      "Plantation states should link health camps with existing labour welfare boards.", "published", 1],

    ["Sikkim Organic Farming and Premium Produce Branding", "Sikkim", "Gangtok", "Department of Agriculture & Horticulture", 2, "Agriculture", 2016, "2016 - 2024", 410000, 640000000, "organic farming,branding,exports", "organic.jpg",
      "100% certified organic area maintained with farm-gate prices 21% above conventional markets for cardamom and large cardamom.",
      "Certification support through producer companies, organic input banks and a state brand with traceability labelling.",
      "Certification cost for smallholders and post-harvest losses in hill transport.",
      "Traceability QR labels, organic input mixing units, cold chain at 6 collection points",
      "8,600 farmer households under certified organic production; exports worth USD 34 million.",
      "Producer companies, not individual farms, should own the brand.",
      "Hill states should invest in grading and packing before promoting exports.", "published", 1],

    ["Delhi Electric Bus Fleet and Low-Emission Mobility", "Delhi", "New Delhi", "Transport Department", 11, "Transport", 2019, "2019 - 2025", 890000, 3800000000, "electric buses,public transport,air quality", "ebus.jpg",
      "1,500 electric buses inducted, displacing about 78,000 tonnes of CO2 per year on high-utility corridors.",
      "Gross cost contracting with performance-based payments, depots retrofitted for charging and priority corridor allocation.",
      "Charging infrastructure permissions and depot land availability.",
      "Battery electric buses, depot charging management, passenger information system",
      "Average wait time on 12 key corridors reduced from 14 to 7 minutes.",
      "Gross cost contracts transfer ridership risk away from operators.",
      "Cities should allocate bus priority lanes before inducting large EV fleets.", "published", 1],

    ["Telangana Rythu Bandhu Farm Investment Support", "Telangana", "Warangal", "Agriculture Department", 2, "Agriculture", 2018, "2018 - 2024", 5800000, 6900000000, "farm income,direct transfer,investment", "farmer.jpg",
      "Seasonal investment support credited to 5.8 million landholding farmers, with input adoption up 19% in surveyed districts.",
      "Aadhaar-linked seasonal transfer tied to land records, plus crop loan waivers and free power supply for agriculture.",
      "Land record fragmentation and tenancy disputes excluding tenant farmers.",
      "Bhoomi land records integration, Aadhaar payment bridge, beneficiary dashboard",
      "Median farmer liquidity gap before kharif sowing reduced by an estimated 34%.",
      "Automated land-record syncing prevented duplicate payments.",
      "States should build a tenancy register before launching income support.", "published", 1],

    ["Mizoram Community-Based Biodiversity Conservation", "Mizoram", "Aizawl", "Environment, Forest & Climate Change Department", 15, "Biodiversity", 2020, "2020 - 2024", 96000, 145000000, "biodiversity,community forest,conservation", "forest.jpg",
      "412 community forests recognised; illegal felling in project areas fell 63% compared with control areas.",
      "Village forest councils notified under the Forest Rights Act, patrol stipends for community guards and native nursery support.",
      "Boundary demarcation disputes and dependence on shifting cultivation.",
      "Community patrol app, GPS boundary demarcation, nursery geo-tagging",
      "18,400 hectares under community protection; 1.2 million saplings of native species raised.",
      "Stipends for guards are cheaper than enforcement raids.",
      "States with community forest rights should publish simple annual accounting formats.", "published", 1],

    ["West Bengal Kanyashree Girls' Education and Protection Scheme", "West Bengal", "Kolkata", "Women & Child Development Department", 5, "Women & Child Development", 2013, "2013 - 2025", 4200000, 1980000000, "girls,protection,scholarship", "kanyashree.jpg",
      "4.2 million scholarships and conditional cash transfers disbursed; child marriage registrations in covered districts fell 33%.",
      "Age-verified conditional cash transfer linked to school enrolment, plus institutional tie-ups for rescue and rehabilitation.",
      "Verification delays for beneficiaries with incomplete identity documents.",
      "State scholarship portal, school-level verification workflow, helpline integration",
      "Net enrolment of adolescent girls improved by 18 percentage points in 10 districts.",
      "A single scholarship portal with school-level verification scaled fastest.",
      "Schemes should combine cash transfer with a functioning protection helpline.", "published", 1],

    ["Punjab Crop Residue Management and In-Situ Incorporation", "Punjab", "Ludhiana", "Department of Agriculture", 13, "Agriculture", 2019, "2019 - 2024", 720000, 1120000000, "crop residue,stubble burning,zero tillage", "stubble.jpg",
      "Stubble burning incidents down 64% since 2019; custom hiring centres served 720,000 hectares of in-situ incorporation.",
      "Custom hiring centres, per-acre incentive for Happy Seeder adoption and paddy straw bale procurement for biomass plants.",
      "Small landholdings making machinery hire uneconomical in a single season.",
      "Happy Seeder, straw balers, satellite fire-alert monitoring, custom hiring app",
      "Average farm emission reduction of 0.41 tonnes CO2e per hectare under covered areas.",
      "Custom hiring centres work best when operated by farmer producer organisations.",
      "States should coordinate procurement of straw residue with biomass demand before banning burning.", "published", 1],

    ["Jharkhand MGNREGA Works and Social Audit Reform", "Jharkhand", "Ranchi", "Rural Development Department", 8, "Employment", 2019, "2019 - 2024", 2900000, 830000000, "employment,social audit,must-work", "nrega.jpg",
      "Average days of employment per household rose from 112 to 154; social audits flagged and corrected 9,400 payment discrepancies.",
      "Must-work registers at panchayat level, consolidated vendor for works and quarterly social audit camps with gram sabhas.",
      "Delayed wage payments due to fund flow mismatches at the state level.",
      "NREGASoft works dashboard, geo-tagged assets, social audit mobile checklist",
      "Payment delay beyond 15 days reduced from 31% to 7% of job cards.",
      "Public reading of audit findings in gram sabha creates real accountability.",
      "States should pre-position wage funds before the peak kharif work season.", "published", 1],

    ["Goa Coastal Zone Waste Segregation and Blue Bin Programme", "Goa", "Panaji", "Directorate of Environment", 12, "Waste Management", 2021, "2021 - 2024", 340000, 220000000, "waste segregation,source separation,circularity", "waste.jpg",
      "Source segregation reached 88% of urban households; landfill deliveries fell 47% in corporation areas.",
      "Colour-coded bin distribution, ward-level collection schedules and buy-back rates published for dry waste aggregators.",
      "Seasonal tourism inflating waste volumes by 3x in coastal wards.",
      "Waste tracking QR tags, aggregation centre weighing app, public dashboard",
      "1,100 tonnes per month of dry waste diverted from landfill.",
      "Publishing buy-back prices kept informal aggregators engaged.",
      "Tourist states should plan temporary processing capacity for peak season.", "published", 1],

    ["Uttar Pradesh Mother and Child Health Express Clinics", "Uttar Pradesh", "Lucknow", "Directorate of Family Welfare", 3, "Health", 2022, "2022 - 2025", 2600000, 740000000, "maternal health,ASHA,telemedicine", "clinic.jpg",
      "First-trimester registration rose to 79%; 14,800 high-risk pregnancies referred with transport support within 2 hours.",
      "ASHA-led doorstep identification, mobile medical units for block-level gaps and 24x7 referral transport vouchers.",
      "Referral transport availability in night hours across sparse blocks.",
      "e-Sanjeevani tele-consultation, maternal risk assessment app, ambulance GPS",
      "Maternal mortality ratio in covered districts reported at 128 per 100,000 live births.",
      "Transport vouchers with a single helpline number were the decisive intervention.",
      "States should map facility gaps before adding new mobile units.", "published", 1],

    ["Karnataka Farmer Producer Organisation (FPO) Scale-Up", "Karnataka", "Dharwad", "Department of Agriculture & Marketing", 8, "Agriculture", 2020, "2020 - 2024", 540000, 680000000, "FPO,market linkages,agri business", "fpo.jpg",
      "186 FPOs registered with aggregate turnover of ₹1,140 crore; member farmers earned 16% more than non-members.",
      "Cluster-based handholding through professional FPO managers, shared produce collection centres and e-NAM integration.",
      "Working capital gaps during the first two procurement seasons.",
      "e-NAM mandi integration, FPO accounting platform, soil and lab testing vans",
      "Average FPO turnover grew from ₹1.8 crore to ₹6.1 crore in four years.",
      "Professional managers, not committee volunteers, should run FPO operations.",
      "States should provide working capital guarantees alongside registration support.", "published", 1],

    ["Chhattisgarh PDS Fortification and Nutrition Surveillance", "Chhattisgarh", "Bilaspur", "Food & Nutrition Security Department", 2, "Food & Nutrition", 2021, "2021 - 2025", 1900000, 355000000, "fortification,micronutrients,PDS", "fortification.jpg",
      "Fortified rice distributed across 28,000 ration shops; childhood stunting prevalence in pilot blocks fell 6 percentage points.",
      "Fortified rice milling standards, anaemia screening at ration shops and village nutrition committees tracking child growth.",
      "Milling uniformity and acceptance of fortified rice in tribal hamlets.",
      "Fortification quality labs, growth monitoring app, nutrition committee register",
      "Haemoglobin improvement of 1.1 g/dL on average among screened women in pilot blocks.",
      "Nutrition committees are strongest when their meetings are linked to ration shop days.",
      "States should pair fortification with behaviour-change communication.", "published", 1],

    ["Ladakh Solar Micro-Grids for Remote Villages", "Ladakh", "Leh", "Power Development Department", 7, "Energy", 2021, "2021 - 2025", 42000, 198000000, "micro grid,solar,remote villages", "microgrid.jpg",
      "38 solar-battery micro-grids electrified 42 remote settlements previously dependent on diesel gensets.",
      "Hybrid solar-battery systems with local operator training, tiered tariff collection and remote performance monitoring.",
      "Extreme cold reducing battery life and winter maintenance access.",
      "Lithium battery packs, SCADA-lite monitoring, local operator mobile reporting",
      "Diesel consumption displaced by an estimated 1.9 million litres per year.",
      "Training two operators per village avoids single-point failure.",
      "Remote regions should budget for battery replacement from year one.", "published", 1],

    ["Manipur Women's Livelihood and Handloom Cluster Programme", "Manipur", "Imphal", "Directorate of Industries & Commerce", 5, "Women & Child Development", 2020, "2020 - 2024", 78000, 165000000, "handloom,women livelihood,craft", "handloom.jpg",
      "2,400 weavers enrolled with guaranteed offtake; average monthly weaving income rose 31%.",
      "Design clusters with master weavers, GI tagging support, e-commerce onboarding and raw material revolving funds.",
      "Power loom competition and inconsistent yarn quality.",
      "Weavers' mobile catalogue, GI tag verification, marketplace integration",
      "₹96 crore of handloom output sold through the cluster in four years.",
      "Guaranteed offtake matters more than credit alone.",
      "Craft states should pair design support with quality certification.", "published",  0],

    ["Uttarakhand Watershed and Springshed Rejuvenation", "Uttarakhand", "Nainital", "Forest & Environment Department", 6, "Water", 2018, "2018 - 2024", 310000, 520000000, "watershed,springshed,water security", "watershed.jpg",
      "126 springs with perennial flow restored, benefiting 412 habitations through the dry season.",
      "Springshed mapping with hydrogeologists, contour trenching, check dams and water user associations.",
      "Land degradation on steep slopes and competing summer demand.",
      "Hydrogeological survey, drip irrigation kits, spring monitoring sensors",
      "Dry-season spring discharge improved by an average of 38% at monitored outlets.",
      "Community water user associations must own maintenance from the start.",
      "Hill states should prioritise springshed mapping before new storage works.", "published", 0],

    ["Bihar Public Health Engineering - Arsenic Mitigation", "Bihar", "Bhagalpur", "Public Health Engineering Department", 6, "Water", 2019, "2019 - 2025", 1450000, 640000000, "arsenic,safe drinking water,testing", "arsenic.jpg",
      "96,000 arsenic-affected households shifted to iron-arsenic removal units; urinary arsenic levels fell 27% in tested cohorts.",
      "Community-level arsenic removal plants, household biosand filters and quarterly water quality testing by para-hydrologists.",
      "Plant maintenance lapses after the first year of operation.",
      "Arsenic removal units, field test kits, water quality MIS",
      "1,840 water quality parameters monitored monthly across 42 blocks.",
      "Annual O&M contracts prevent plant abandonment.",
      "Affected states should publish testing results at the panchayat level.", "published", 0],

    ["Odisha Tribal Education - Mo School and Residential Hostels", "Odisha", "Koraput", "School & Mass Education Department", 4, "Education", 2019, "2019 - 2024", 860000, 930000000, "tribal education,hostels,Mo School", "school.jpg",
      "Transition from primary to middle school in 12 tribal districts improved from 68% to 87%.",
      "Residential hostels with local-language bridge courses, alumni mentoring and Mo School alumni contributions funding library upgrades.",
      "Teacher vacancies in remote tribal blocks and first-generation learner gaps.",
      "Adaptive learning tablets, hostel management system, alumni network portal",
      "9,100 students from 12 districts cleared class 10 board exams in the latest cycle.",
      "Alumni mentoring gave students a visible role model nearby.",
      "States should pair hostels with bridge courses in the local language.", "published", 0],

    ["Maharashtra Smart Village and Gram Panchayat Digital Services", "Maharashtra", "Pune", "Rural Development Department", 16, "Digital Governance", 2020, "2020 - 2024", 2700000, 720000000, "digital services,panchayat,UMANG", "smartvillage.jpg",
      "5,900 gram panchayats enabled for 63 e-services; average citizen queue time at panchayat offices fell from 47 to 9 minutes.",
      "Common service centres upgraded as panchayat service points, operator training and a single window for certificates.",
      "Connectivity outages in hilly talukas.",
      "UMANG integration, digital kiosk, e-sign for certificates",
      "14.6 million certificates issued digitally over four years.",
      "Operator retention incentives kept service points functional.",
      "States should fund operator stipends, not just hardware.", "published", 0],

    ["Haryana Air Quality and Stubble Management Command Centre", "Haryana", "Gurugram", "Environment & Climate Change Department", 13, "Environment", 2020, "2020 - 2024", 560000, 480000000, "air quality,monitoring,command centre", "air.jpg",
      "Particulate matter hotspots identified within 3 km grid; targeted enforcement reduced peak PM10 episodes by 19%.",
      "A state command centre fusing ambient monitoring, farm fire alerts and enforcement dispatch with a public AQ dashboard.",
      "Coordinating multiple agencies during inversion weeks.",
      "Air quality sensor network, satellite fire alerts, enforcement dispatch app",
      "Response time to new hotspots cut from 6 hours to 80 minutes.",
      "A single fused dashboard ended inter-agency blame during smoke episodes.",
      "States should pre-agree escalation protocols before the winter season.", "published", 0],

    ["Kerala Ayushman Bharat Integration and Health Insurance Portability", "Kerala", "Kochi", "Directorate of Health Services", 3, "Health", 2021, "2021 - 2024", 1300000, 390000000, "health insurance,portability,empanelment", "insurance.jpg",
      "1.3 million families used portability across empanelled hospitals; claim settlement time reduced to 8.4 days.",
      "State top-up insurance layered over Ayushman Bharat, common empanelment standards and pre-authorisation on a single portal.",
      "Private hospital empanelment disputes over package rates.",
      "Portability portal, pre-authorisation API, claims analytics dashboard",
      "Denial rate for eligible claims reduced from 12% to 4%.",
      "State top-up schemes reduce disputes over national package rates.",
      "States should publish an empanelment grievance pathway with timelines.", "published", 0],

    ["Arunachal Pradesh Last-Mile Health Outreach with Drone Corridors", "Arunachal Pradesh", "Itanagar", "National Health Mission", 3, "Health", 2022, "2022 - 2025", 180000, 275000000, "drone delivery,diagnostics,last mile", "drone.jpg",
      "Diagnostic sample transport time to district hospitals fell from 9 hours to 52 minutes on three pilot corridors.",
      "Drone corridors for specimen transport, radio-linked helipads and trained ground handlers at health sub-centres.",
      "Weather windows and civil aviation clearances for flight paths.",
      "BVLOS drone operations, weather hold alerts, chain-of-custody QR",
      "11,400 samples transported; 3.1% rejection rate for temperature-sensitive specimens.",
      "Ground handlers matter more than aircraft range.",
      "States should start with specimen transport before attempting vaccine delivery.", "published", 0],

    ["Nagaland Community Forest Management and Eco-Tourism", "Nagaland", "Kohima", "Forest Department", 15, "Biodiversity", 2019, "2019 - 2024", 64000, 118000000, "community forest,eco tourism,livelihood", "ecotourism.jpg",
      "23 community forests under management plans generated ₹4.2 crore of eco-tourism revenue for village funds.",
      "Village forest management plans, homestay clusters and guided trekking routes marketed through a state portal.",
      "Visitor pressure on fragile trails and benefit-sharing disputes.",
      "Homestay booking portal, trail GPS mapping, visitor caps",
      "Average village forest fund balance grew to ₹18 lakh across participating villages.",
      "Written benefit-sharing rules before promotion avoids disputes.",
      "States should cap daily visitor numbers on community trails.", "published", 0],

    ["Puducherry Smart Water Metering and Non-Revenue Water Reduction", "Puducherry", "Puducherry", "Water Supply & Sewerage Board", 6, "Urban Development", 2021, "2021 - 2025", 480000, 410000000, "smart meters,leakage,urban water", "smartwater.jpg",
      "Non-revenue water reduced from 38% to 22% through district metered areas and smart prepaid meters.",
      "District metered areas, pressure management and prepaid smart meters with leak alerts.",
      "Retrofitting meters in dense heritage quarters.",
      "Smart prepaid meters, acoustic leak detection, SCADA pressure sensors",
      "12.4 million cubic metres of treated water saved annually.",
      "Leak detection should precede meter replacement to avoid recording waste.",
      "Utilities should establish district metered areas before large capex.", "published", 0],

    ["Jammu & Kashmir Apple Value Chain and Cold Chain Mission", "Jammu and Kashmir", "Srinagar", "Agriculture Production Department", 8, "Agriculture", 2020, "2020 - 2024", 470000, 890000000, "cold chain,horticulture,value chain", "apple.jpg",
      "Post-harvest losses for apple reduced from 31% to 12%; grower realisations up 24% through controlled atmosphere storage.",
      "Controlled atmosphere storage clusters, grading lines, e-NAM integration and transport subsidy to mandis.",
      "Fragmented grading standards and road closures in winter.",
      "Grading and packing lines, CA storage sensors, e-NAM integration",
      "1.9 lakh metric tonnes of controlled atmosphere capacity added across 7 clusters.",
      "Common grading standards unlocked wholesale buyer contracts.",
      "Horticulture states should agree grading standards before adding storage.", "published", 0],

    ["Chandigarh Cycle-to-Work and Integrated Public Transit App", "Chandigarh", "Chandigarh", "Transport & Traffic Police", 11, "Transport", 2019, "2019 - 2024", 260000, 145000000, "cycling,public transit,mobility", "cycle.jpg",
      "Cycling mode share rose from 6.4% to 11.2%; integrated app ticketing across bus and e-rickshaw services reached 210,000 users.",
      "Protected cycle lanes on 18 corridors, cycle-to-work employer incentives and a single mobility app for all modes.",
      "Last-mile connectivity between bus terminals and workplaces.",
      "Integrated ticketing app, cycle docking stations, transit data dashboard",
      "Public transport ridership up 17% with average commute time down 11 minutes.",
      "Employer incentives moved more commuters than infrastructure alone.",
      "Cities should integrate parking policy with cycle lane planning.", "published", 0],

    ["Tripura Rural Livelihood and Rubber Plantation Rehabilitation", "Tripura", "Agartala", "Rural Development & Panchayat Raj Department", 1, "Livelihood", 2018, "2018 - 2024", 240000, 360000000, "livelihood,plantation,poverty", "livelihood.jpg",
      "Households below the poverty line in covered blocks fell from 34% to 19% based on proxy means testing.",
      "Self-help group federations, rubber plantation support with tapping training and revolving funds for village enterprises.",
      "Delayed tapping maturity for newly planted estates.",
      "SHG federation MIS, block poverty tracking dashboard, mobile accounting",
      "11,200 SHGs mobilised with savings of ₹96 crore.",
      "Revolving funds work when repayment is social, not contractual.",
      "States should align support with crop gestation periods.", "published", 0],

    ["Bihar Urban Sanitation and Faecal Sludge Management", "Bihar", "Patna", "Urban Development & Housing Department", 6, "Sanitation", 2020, "2020 - 2024", 720000, 585000000, "FSM,sanitation,urban", "sanitation.jpg",
      "34 treatment plants commissioned; open defecation free certification maintained in 121 urban local bodies.",
      "Decentralised faecal sludge treatment plants, service provider contracts with weighing-based tariffs and public toilet mapping.",
      "Service provider viability in small towns with low collection volumes.",
      "GPS-tracked desludging trucks, plant SCADA, public toilet mapping app",
      "8,400 septic tanks emptied safely per month under the formal contract system.",
      "Tariff-based contracts with measured volumes kept trucks compliant.",
      "States should cluster small towns into viable service contracts.", "published", 0],

    ["Assam Flood Forecasting and Community Response Network", "Assam", "Guwahati", "Water Resources Department", 13, "Disaster Management", 2021, "2021 - 2025", 1800000, 690000000, "flood forecasting,early warning,community", "flood.jpg",
      "Lead time for Brahmaputra flood warnings extended from 24 to 72 hours in 9 districts.",
      "Telemetric gauge network, district control rooms and trained community response volunteers in char (river island) villages.",
      "Char villages shifting with river dynamics, invalidating fixed infrastructure.",
      "Telemetric gauges, flood forecasting model, volunteer alert app",
      "Evacuation compliance improved to 91% in the 6 most exposed districts.",
      "Volunteer networks must be retrained after every river course change.",
      "Basin states should share gauge data through a common protocol.", "published", 0],

    ["Himachal Pradesh Millet Mission and Nutri-Cereal Promotion", "Himachal Pradesh", "Mandi", "Agriculture Department", 2, "Agriculture", 2022, "2022 - 2025", 130000, 245000000, "millets,nutri cereals,climate crops", "millet.jpg",
      "Millet acreage expanded 41% with procurement at minimum support price for 12,400 farmers.",
      "Seed distribution of climate-resilient varieties, procurement centres and inclusion of millets in the public distribution and mid-day meal menus.",
      "Low market awareness and limited processing capacity.",
      "Seed bank, procurement MIS, food processing units, school meal inclusion",
      "Farm-level water use fell an estimated 38% per hectare compared with paddy.",
      "Including millets in school meals created steady demand.",
      "States should invest in processing before expanding acreage.", "published", 0],

    ["Odisha Mission Shakti Women's Self-Help Group Enterprise Scale-Up", "Odisha", "Bhubaneswar", "Mission Shakti Department", 5, "Women & Child Development", 2019, "2019 - 2025", 7100000, 1250000000, "SHG,enterprise,women empowerment", "shakti.jpg",
      "7.1 million women in 700,000 SHGs; 62,000 SHGs graduated to community investment funds.",
      "Three-tier federation (village, block, district), bank linkage with community investment funds and PDS shop allotments to SHGs.",
      "Non-performing loans at cluster level.",
      "SHG credit platform, bank linkage dashboard, community investment fund MIS",
      "Aggregate SHG savings reached ₹5,800 crore with loan recovery above 98%.",
      "Community investment funds absorb risk better than individual loans.",
      "States should graduate SHGs in cohorts with handholding support.", "published", 0],

    ["Gujarat Smart City Solid Waste Processing at Scale", "Gujarat", "Ahmedabad", "Urban Development & Urban Housing Department", 12, "Waste Management", 2018, "2018 - 2024", 1400000, 1450000000, "WTE,composting,solid waste", "swm.jpg",
      "2,900 tonnes per day of waste processed through material recovery, composting and refuse-derived fuel, with landfilling reduced 58%.",
      "Integrated processing facilities, wet waste segregation at source and a unified weighing and billing system for transporters.",
      "Contaminated waste streams lowering RDF calorific value.",
      "Weighbridge automation, plant SCADA, collection route optimisation",
      "₹41 crore of recovered material sold annually to offset processing costs.",
      "Transporter billing tied to gate weights ended reporting disputes.",
      "Cities should fund segregation before building processing plants.", "published", 0],

    ["West Bengal Safe Motherhood Transport Voucher Scheme", "West Bengal", "Howrah", "Health & Family Welfare Department", 3, "Health", 2020, "2020 - 2024", 950000, 315000000, "maternal transport,voucher,safe motherhood", "transport.jpg",
      "Institutional delivery coverage in remote blocks rose to 94%, with 680,000 transport vouchers issued.",
      "Demand-side transport vouchers redeemable with any registered vehicle operator, plus 24x7 facility readiness checks.",
      "Operator refusal for long-distance night trips.",
      "Voucher redemption portal, ambulance GPS, facility readiness dashboard",
      "Facility delivery among second-born children increased by 21 percentage points.",
      "Open operator networks avoid ambulance shortage during peaks.",
      "States should publish a standard voucher redemption rate.", "published", 0],

    ["Madhya Pradesh Ladli Behna and Women's Financial Inclusion", "Madhya Pradesh", "Bhopal", "Women & Child Development Department", 5, "Financial Inclusion", 2023, "2023 - 2025", 3300000, 1600000000, "women,DBT,financial inclusion", "behna.jpg",
      "3.3 million women received monthly transfers into Jan Dhan accounts, with 91% reporting independent control of the funds.",
      "Aadhaar-seeded monthly transfer with a financial literacy module delivered through SHG meetings.",
      "Account dormancy for women without active banking access.",
      "Jan Dhan DBT, KYC camps, SHG financial literacy curriculum",
      "New savings deposits by beneficiaries grew an estimated ₹2,100 crore in 18 months.",
      "Pairing transfers with literacy sessions improved savings behaviour.",
      "States should monitor fund control, not just account opening.", "published", 0]
  ];

  const ins = db.prepare(`INSERT INTO solutions
    (title,description,state,district,department,sdg_goal,sector,implementation_year,implementation_duration,
     target_beneficiaries,challenges,methodology,technologies,project_cost,outcomes,results,lessons,recommendations,
     status,is_featured,tags,image,created_by,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

  for (let i = 0; i < S.length; i++) {
    const r = S[i];
    const [title, state, district, dept, sdg, sector, year, dur, ben, cost, tags, image,
      outcomes, method, challenges, tech, results, lessons, recos, status, featured] = r;
    const description = `${title} is a demonstration SDG solution record from ${state}, implemented by the ${dept}. It is catalogued under SDG ${sdg} (${sector}) as part of the SDG Knowledge Hub sample dataset.`;
    await ins.run(title, description, state, district, dept, sdg, sector, year, dur, ben,
      challenges, method, tech, cost, outcomes, results, lessons, recos,
      status, featured, tags, image ? '/img/' + image.replace(/\.jpg$/, '.svg') : null,
      (i % 2) + 1, now, now);
  }

  /* ------------------------------------------------------ case studies */
  const CS = [
    [1, "himachal-jal-jeevan-case-study", "Himachal Pradesh: Delivering Tap Water to Every Hill Household"],
    [2, "kerala-food-security-case-study", "Kerala: Community Kitchens as Food Security Infrastructure"],
    [5, "odisha-zero-casualty-cyclone-case-study", "Odisha: Engineering a Zero-Casualty Cyclone Response"],
    [7, "gujararat-dairy-cooperative-case-study", "Gujarat: How Cooperatives Built a Dairy Livelihood Engine"],
    [14, "west-bengal-kanyashree-case-study", "West Bengal: Kanyashree and the Economics of Keeping Girls in School"],
    [17, "punjab-stubble-management-case-study", "Punjab: Cutting Crop Residue Burning Through Custom Hiring"],
    [32, "odisha-mission-shakti-case-study", "Odisha: Mission Shakti and the Graduation of Self-Help Groups"],
    [6, "rajasthan-solar-park-case-study", "Rajasthan: Turning Degraded Commons into Solar Capacity"]
  ];
  const csIns = db.prepare(`INSERT INTO case_studies
    (solution_id,slug,title,overview,problem,objectives,location,steps,resources,cost,tech,challenges,impact,lessons,recommendations,status,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

  for (const [sid, slug, title] of CS) {
    const sol = await db.prepare('SELECT * FROM solutions WHERE id=?').get(sid);
    if (!sol) continue;
    const overview = `This case study documents "${sol.title}", a ${sol.sector} intervention implemented in ${sol.district}, ${sol.state} by the ${sol.department}. The initiative supports SDG ${sol.sdg_goal} and is catalogued in the SDG Knowledge Hub as demonstration content.`;
    const problem = `Before the intervention, ${sol.state} faced persistent gaps in ${sol.sector.toLowerCase()} service delivery. ${sol.challenges}`;
    const objectives = `The programme was designed to: (1) close the documented service gap in ${sol.district}; (2) create a repeatable delivery model that other districts of ${sol.state} can adopt; (3) produce measurable outcomes that can be tracked annually against SDG ${sol.sdg_goal} indicators; and (4) build community ownership so that benefits survive beyond the project period.`;
    const location = `${sol.district} district, ${sol.state}. Target population: approximately ${Number(sol.target_beneficiaries).toLocaleString('en-IN')} beneficiaries, with implementation coverage prioritised in the most underserved blocks first.`;
    const steps = `Phase 1 - Baseline and stakeholder mapping (district administration, line departments, panchayati raj institutions and community groups).\nPhase 2 - Capacity building of frontline staff and formation of oversight committees.\nPhase 3 - Phased rollout beginning with pilot blocks, with fortnightly review meetings.\nPhase 4 - Technology integration and service standardisation using ${sol.technologies}.\nPhase 5 - Convergence with related state schemes and annual third-party verification.`;
    const resources = `Human resources: district project team, block-level coordinators and trained community volunteers. Financial resources: ₹${Number(sol.project_cost).toLocaleString('en-IN')} sanctioned under the programme. Physical assets: field offices, equipment and digital infrastructure as listed under technologies used. Institutional resources: MoUs with line departments and panchayati raj institutions.`;
    const cost = `Total implementation cost: ₹${Number(sol.project_cost).toLocaleString('en-IN')} over ${sol.implementation_duration}. Indicative unit cost per beneficiary: ₹${Math.round(sol.project_cost / Math.max(sol.target_beneficiaries, 1)).toLocaleString('en-IN')}.`;
    const tech = sol.technologies;
    const challenges = sol.challenges;
    const impact = `${sol.outcomes} Measured results: ${sol.results}`;
    const lessons = sol.lessons;
    const recommendations = sol.recommendations;
    await csIns.run(sid, slug, title, overview, problem, objectives, location, steps, resources, cost, tech, challenges, impact, lessons, recommendations, 'published', now);
  }

  /* ---------------------------------------------------------- comments */
  const cIns = db.prepare('INSERT INTO comments (solution_id,user_id,name,body,created_at) VALUES (?,?,?,?,?)');
  await cIns.run(1, 3, 'Vikram Singh', 'Excellent documentation of the village committee model. Would love to see the maintenance cost per connection.', now);
  await cIns.run(1, 2, 'Ananya Rao', 'We are adapting this approach for our spring-fed villages in Karnataka. The catchment protection point is often missed.', now);
  await cIns.run(5, 3, 'Vikram Singh', 'The shelter-first strategy is a lesson many coastal states should replicate before investing in better forecasts.', now);
  await cIns.run(14, 2, 'Ananya Rao', 'Combining the stipend with a named mentor teacher is a detail worth scaling.', now);
  await cIns.run(32, 3, 'Vikram Singh', 'Community investment funds seem to be the key difference versus individual loan models.', now);

  /* ---------------------------------------------------- view / feature */
  await db.prepare('UPDATE solutions SET views = ? WHERE id = 1').run(412);
  await db.prepare('UPDATE solutions SET views = ? WHERE id = 5').run(388);
  await db.prepare('UPDATE solutions SET views = ? WHERE id = 14').run(356);

  const seeded = (await db.prepare('SELECT COUNT(*) c FROM solutions').get()).c;
  console.log(`  ✓ Seeded ${seeded} solutions, ${CS.length} case studies, ${users.length} users.`);
}

module.exports = seed;
