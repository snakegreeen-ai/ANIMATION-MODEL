/**
 * V25 機器一覧の区分の英語名（機器の英語名は、それぞれの機器データの enName）
 */
(function (global) {
    'use strict';

    global.ZRM = global.ZRM || {};

    const AREA_EN = {
        entry: '1. Entry Section (POR, Coil Car, Scale)',
        left: '2. Left Tension Reel Side (LTR, Gauges, Wiper)',
        mill: '3. 20-High Cluster Mill (Housings, Mechanism, Sprays)',
        right: '4. Right Tension Reel Side (RTR, Gauges, Wiper)',
        rollchange: '5. Roll Change, 2F Pulpit & Sensors',
        drive: '6. Main Motors & Drives',
        hydraulic: '7. Basement: Hydraulic System',
        coolant: '8. Basement: Coolant & Fume Exhaust',
        facility: '9. Building & Common Facilities',

        pltcm_entry_area: '1. Entry Section (Double POR, Welder, Entry Looper)',
        pltcm_pickling_area: '2. Loopers, Bridles, Pickling & Side Trimmer',
        pltcm_tcm_area: '3. 6-High 5-Stand Tandem Cold Mill',
        pltcm_delivery_area: '4. Rotary Shear, Carousel Reel & Inspection',
        pltcm_control_area: '5. Operator Pulpits (Entry, Trimmer, TCM)',
        pltcm_facility_area: '6. Building & Common Facilities',

        cgl_entry_area: '1. Entry Section (Reels, Welder, Entry Looper)',
        cgl_cleaning_area: '2. Cleaning (Alkali, Electrolytic, Rinse)',
        cgl_furnace_area: '3. Vertical Annealing Furnace',
        cgl_coating_area: '4. Coating, Galvannealing & Cooling Tower',
        cgl_finishing_area: '5. Skin Pass Mill, Leveler, Coater & Loopers',
        cgl_exit_area: '6. Exit Section (Trimmer, Inspection, Shear, Reel)',
        cgl_utility_area: '7. Pulpits, Induction Power Supply & Basement',
        cgl_facility_area: '8. Building & Common Facilities',

        steel_coke_area: '1. Coke Ovens',
        steel_bf_area: '2. Blast Furnace (Ironmaking)',
        steel_bof_area: '3. Hot Metal Pretreatment & Converter',
        steel_refine_area: '4. Tapping & Secondary Refining',
        steel_cc_area: '5. Continuous Casting & Slabs',
        steel_utility_area: '6. Control Rooms & Utilities',
        steel_facility_area: '7. Building & Common Facilities',

        hsm_yard_area: '1. Slab Yard & Reheating Furnace',
        hsm_rough_area: '2. Roughing Mills (Descaling, R1, R2)',
        hsm_finish_area: '3. Finishing Mills (F1-F7)',
        hsm_cooling_area: '4. Gauges & Run-Out Table Cooling',
        hsm_coiler_area: '5. Down Coilers & Coil Discharge',
        hsm_utility_area: '6. Pulpits, Hydraulics & Water Treatment',
        hsm_facility_area: '7. Building & Common Facilities'
    };

    // 電気室は、部屋の名前と階を組み合わせる
    const ROOMS = {
        zrm_er: 'Electrical Room', pltcm_er1: 'Entry Electrical Room', pltcm_er2: 'Exit Electrical Room',
        cgl_er1: 'Entry Electrical Room', cgl_er2: 'Exit Electrical Room',
        steel_er1: 'Ironmaking Electrical Room', steel_er2: 'Steelmaking Electrical Room',
        hsm_er1: 'Roughing Electrical Room', hsm_er2: 'Finishing Electrical Room'
    };
    const FLOORS = { f1: '1F Power Room', f2: '2F Control Room', cable: 'Cable Rooms & Building' };
    Object.keys(ROOMS).forEach(function (r) {
        Object.keys(FLOORS).forEach(function (f) { AREA_EN[r + '_' + f] = ROOMS[r] + ': ' + FLOORS[f]; });
    });

    global.ZRM.AREA_EN = Object.freeze(AREA_EN);
})(window);
