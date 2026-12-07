import type { CSSProperties } from "react";

// circles are [cx, cy, r] triples.
const icon = (paths: string[], circles?: Array<[number, number, number]>) => ({ paths, circles });
const icons: Record<string, { paths: string[]; circles?: Array<[number, number, number]> }> = {
    laptop: icon([
        "M4 5h16v11H4z",
        "M2 19h20l-2-3H4z",
        "M8 8h8v5H8z"
    ]),
    person: icon([
        "M4 21c.5-4 3.2-6 8-6s7.5 2 8 6",
        "M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"
    ]),
    briefcase: icon([
        "M3 8h18v12H3z",
        "M8 8V5h8v3",
        "M3 13h18",
        "M10 13v2h4v-2"
    ]),
    document: icon([
        "M6 3h9l4 4v14H6z",
        "M15 3v5h4",
        "M9 12h7",
        "M9 16h7"
    ]),
    check: icon([
        "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z",
        "m7 12 3 3 7-7"
    ]),
    code: icon([
        "m8 6-5 6 5 6",
        "m16 6 5 6-5 6",
        "m14 4-4 16"
    ]),
    flask: icon([
        "M9 3h6",
        "M10 3v7l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3",
        "M7 16h10"
    ]),
    rocket: icon([
        "M14 4c3-2 5-2 7-2 0 2 0 4-2 7l-6 6-5-5z",
        "m8 10-4 1-2 4 6-1",
        "m14 16-1 6 4-2 1-5",
        "M8 16l-4 4",
        "M15 8h.01"
    ]),
    building: icon([
        "M4 21V5h11v16",
        "M15 10h5v11",
        "M2 21h20",
        "M7 8h2",
        "M11 8h1",
        "M7 12h2",
        "M11 12h1",
        "M7 16h2",
        "M11 16h1"
    ]),
    plan: icon([
        "M4 4h16v16H4z",
        "M7 8h10",
        "M7 12h6",
        "M7 16h8",
        "M16 15l2 2 4-5"
    ]),
    crane: icon([
        "M4 21h16",
        "M7 21V5h3v16",
        "M5 7h14",
        "M8 5h11l-4 3",
        "M15 7v7",
        "M13 14h4v3h-4z"
    ]),
    inspect: icon([
        "M4 4h13v16H4z",
        "M7 8h6",
        "M7 12h4",
        "m14 16 2 2 5-6"
    ]),
    bulb: icon([
        "M8 14a7 7 0 1 1 8 0c-1 1-1 2-1 3H9c0-1 0-2-1-3z",
        "M9 20h6",
        "M10 23h4",
        "M12 1v2",
        "M3 5l2 1",
        "M21 5l-2 1"
    ]),
    blueprint: icon([
        "M3 4h18v16H3z",
        "M7 8h4v4H7z",
        "M14 8h4",
        "M14 11h4",
        "M7 15h11",
        "M7 18h7"
    ]),
    cube: icon([
        "m12 2 9 5-9 5-9-5z",
        "M3 7v10l9 5 9-5V7",
        "M12 12v10",
        "M7.5 4.5l9 5"
    ]),
    palette: icon([
        "M12 3a9 9 0 1 0 0 18h2a2 2 0 0 0 1-4c-1-1 0-3 2-3a4 4 0 0 0 4-4c0-4-4-7-9-7z"
    ], [
        [
            7,
            9,
            1
        ],
        [
            11,
            6.5,
            1
        ],
        [
            16,
            8,
            1
        ]
    ]),
    pencil: icon([
        "m4 16-1 5 5-1L20 8l-4-4z",
        "m13 7 4 4",
        "M3 21h18"
    ]),
    artwork: icon([
        "M3 4h18v16H3z",
        "M6 17l4-5 3 3 3-5 3 7",
        "M8 8h.01"
    ]),
    camera: icon([
        "M3 7h4l2-3h6l2 3h4v13H3z",
        "M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"
    ]),
    sliders: icon([
        "M4 6h16",
        "M4 12h16",
        "M4 18h16",
        "M8 4v4",
        "M15 10v4",
        "M11 16v4"
    ]),
    storefront: icon([
        "M4 10v11h16V10",
        "M3 10l2-6h14l2 6",
        "M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0",
        "M9 21v-7h6v7"
    ]),
    gear: icon([
        "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
        "M19 13.5l2 1.5-2 3-2.4-1a8 8 0 0 1-2 1.2L14 21h-4l-.6-2.8a8 8 0 0 1-2-1.2L5 18l-2-3 2-1.5a8 8 0 0 1 0-2L3 10l2-3 2.4 1a8 8 0 0 1 2-1.2L10 4h4l.6 2.8a8 8 0 0 1 2 1.2L19 7l2 3-2 1.5a8 8 0 0 1 0 2z"
    ]),
    chart: icon([
        "M4 20V4",
        "M4 20h17",
        "m7 16 4-5 3 2 6-8",
        "M17 5h3v3"
    ]),
    house: icon([
        "m2 11 10-8 10 8",
        "M5 10v11h14V10",
        "M9 21v-7h6v7"
    ]),
    key: icon([
        "M14 8a5 5 0 1 1-2-4",
        "M13 11l8 8",
        "M18 16l2-2",
        "M16 14l-2 2"
    ]),
    eye: icon([
        "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z",
        "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"
    ]),
    book: icon([
        "M3 4c4-2 7-1 9 1v16c-2-2-5-3-9-1z",
        "M21 4c-4-2-7-1-9 1v16c2-2 5-3 9-1z",
        "M6 8h3",
        "M15 8h3"
    ]),
    graduation: icon([
        "m2 9 10-5 10 5-10 5z",
        "M6 11v5c4 3 8 3 12 0v-5",
        "M22 9v7"
    ]),
    trophy: icon([
        "M7 4h10v6a5 5 0 0 1-10 0z",
        "M7 6H3v3c0 3 2 4 5 4",
        "M17 6h4v3c0 3-2 4-5 4",
        "M12 15v4",
        "M8 21h8",
        "M9 19h6"
    ]),
    medical: icon([
        "M12 21s-9-5-9-12a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 7-9 12-9 12z",
        "M12 7v8",
        "M8 11h8"
    ]),
    syringe: icon([
        "m4 20 9-9",
        "m8 16-4-4",
        "m11 13-4-4",
        "m12 8 4 4",
        "m14 6 4 4",
        "m17 3 4 4",
        "M3 21l2-2"
    ]),
    microphone: icon([
        "M12 15a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v7a3 3 0 0 0 3 3z",
        "M5 11a7 7 0 0 0 14 0",
        "M12 18v4",
        "M8 22h8"
    ]),
    publish: icon([
        "M12 16V3",
        "m7 8 5-5 5 5",
        "M5 14v6h14v-6"
    ]),
    calendar: icon([
        "M4 5h16v16H4z",
        "M8 3v4",
        "M16 3v4",
        "M4 9h16",
        "M8 13h3",
        "M8 17h7"
    ]),
    team: icon([
        "M8 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
        "M17 11a3 3 0 1 0 0-6",
        "M2 21c0-4 2-6 6-6s6 2 6 6",
        "M14 16c4-1 7 1 8 5"
    ]),
    execution: icon([
        "M4 4h16v16H4z",
        "m7 12 3 3 7-7"
    ])
};
const workflow = {
    freelancer: { center: icons.laptop, stages: [{ label: "Clients", icon: icons.person }, { label: "Projects", icon: icons.briefcase }, { label: "Tasks", icon: icons.document }, { label: "Delivery", icon: icons.check }] },
    developer: { center: icons.code, stages: [{ label: "Requirements", icon: icons.document }, { label: "Code", icon: icons.laptop }, { label: "Testing", icon: icons.flask }, { label: "Deployment", icon: icons.rocket }] },
    "civil-engineer": { center: icons.building, stages: [{ label: "Planning", icon: icons.plan }, { label: "Structure", icon: icons.blueprint }, { label: "Construction", icon: icons.crane }, { label: "Inspection", icon: icons.inspect }] },
    architect: { center: icons.blueprint, stages: [{ label: "Concepts", icon: icons.bulb }, { label: "Blueprints", icon: icons.plan }, { label: "Modeling", icon: icons.cube }, { label: "Design", icon: icons.building }] },
    "graphic-designer": { center: icons.pencil, stages: [{ label: "Brief", icon: icons.document }, { label: "Concepts", icon: icons.bulb }, { label: "Design", icon: icons.palette }, { label: "Artwork", icon: icons.artwork }] },
    photographer: { center: icons.camera, stages: [{ label: "Subject", icon: icons.person }, { label: "Capture", icon: icons.camera }, { label: "Editing", icon: icons.sliders }, { label: "Delivery", icon: icons.artwork }] },
    "business-owner": { center: icons.storefront, stages: [{ label: "Customers", icon: icons.person }, { label: "Operations", icon: icons.gear }, { label: "Sales", icon: icons.chart }, { label: "Growth", icon: icons.rocket }] },
    "real-estate-agent": { center: icons.house, stages: [{ label: "Properties", icon: icons.house }, { label: "Clients", icon: icons.person }, { label: "Viewing", icon: icons.eye }, { label: "Closing", icon: icons.key }] },
    student: { center: icons.book, stages: [{ label: "Learning", icon: icons.graduation }, { label: "Research", icon: icons.eye }, { label: "Assignments", icon: icons.document }, { label: "Achievements", icon: icons.trophy }] },
    "healthcare-professional": { center: icons.medical, stages: [{ label: "Assessment", icon: icons.inspect }, { label: "Diagnosis", icon: icons.medical }, { label: "Treatment", icon: icons.syringe }, { label: "Care", icon: icons.person }] },
    "content-creator": { center: icons.camera, stages: [{ label: "Ideas", icon: icons.bulb }, { label: "Recording", icon: icons.microphone }, { label: "Editing", icon: icons.sliders }, { label: "Publishing", icon: icons.publish }] },
    "general-professional": { center: icons.person, stages: [{ label: "Planning", icon: icons.calendar }, { label: "Collaboration", icon: icons.team }, { label: "Execution", icon: icons.execution }, { label: "Results", icon: icons.chart }] }
};
export function getProfessionWorkflowStages(profession: string) {
    return workflow[profession as keyof typeof workflow].stages.map((stage: any) => stage.label);
}
const NODE_POSITIONS = [
    [
        64,
        19
    ],
    [
        64,
        51
    ],
    [
        296,
        19
    ],
    [
        296,
        51
    ]
];
const ROUTES = [
    "M77 19 C111 18 134 24 159 31",
    "M77 51 C111 50 135 43 159 37",
    "M201 31 C226 24 249 18 283 19",
    "M201 37 C225 43 249 50 283 51"
];
function Shape({ shape, scale = 0.65 }: any) {
    return <g transform={`translate(0 0) scale(${scale})`} className="profession-icon-shape">
      {shape.paths.map((path: any, index: any) => <path d={path} key={`p${index}`} />)}
      {shape.circles?.map(([cx, cy, r]: any, index: any) => <circle cx={cx} cy={cy} r={r} key={`c${index}`} />)}
    </g>;
}
function ProfessionWorkflow({ profession, accentColor, animated, compact = false, label = "" }: any) {
    const data = workflow[profession as keyof typeof workflow];
    return <div className="profession-illustration-frame">
      <svg className="profession-illustration" viewBox="0 0 360 82" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" style={{ "--profession-accent-color": accentColor } as CSSProperties}>
        <g className="profession-workflow-connections" aria-hidden="true">
          {ROUTES.map((path, index) => <g key={`route-${index}`}>
            <path className="profession-workflow-line" d={path} />
            {animated ? <path className="profession-flow-dot" d={path} pathLength={1} style={{ "--flow-duration": `${4.5 + index * 0.48}s`, "--flow-delay": `${index * 0.34}s` } as CSSProperties} /> : null}
          </g>)}
        </g>
        <circle className="profession-cover-ring" cx="180" cy="34" r="21" />
        {data.stages.map((stage: any, index: any) => {
                        const [x, y] = NODE_POSITIONS[index];
                        return <g className="profession-workflow-node" key={stage.label}>
          <circle className="profession-workflow-node-shell" cx={x} cy={y} r="10.5" />
          <g transform={`translate(${x - 8} ${y - 8})`} className="profession-workflow-icon">
            <Shape shape={stage.icon} />
          </g>
        </g>;
                    })}
        <circle className="profession-workflow-center" cx="180" cy="34" r="17" />
        <g transform="translate(172 26)" className="profession-workflow-icon profession-workflow-icon--center">
          <Shape shape={data.center} />
        </g>
      </svg>
      {!compact ? data.stages.map((stage: any, index: any) => {
                const [x, y] = NODE_POSITIONS[index];
                return <span className="profession-stage-label" aria-hidden="true" style={{ left: `${x / 360 * 100}%`, ...y < 34 ? { top: -4 } : { bottom: 0 } }} key={`label-${stage.label}`}>
        {stage.label.toUpperCase()}
      </span>;
            }) : null}
      {!compact ? <span className="profession-cover-label" aria-hidden="true">{label.slice(0, 26).toUpperCase()}</span> : null}
    </div>;
}
export function FreelancerCoverIllustration({ accentColor, animated, compact, label }: any) {
    return <ProfessionWorkflow profession="freelancer" accentColor={accentColor} animated={animated} compact={compact} label={label} />;
}
export function CivilEngineerCoverIllustration({ accentColor, animated, compact, label }: any) {
    return <ProfessionWorkflow profession="civil-engineer" accentColor={accentColor} animated={animated} compact={compact} label={label} />;
}
export function ArchitectCoverIllustration({ accentColor, animated, compact, label }: any) {
    return <ProfessionWorkflow profession="architect" accentColor={accentColor} animated={animated} compact={compact} label={label} />;
}
export function DeveloperCoverIllustration({ accentColor, animated, compact, label }: any) {
    return <ProfessionWorkflow profession="developer" accentColor={accentColor} animated={animated} compact={compact} label={label} />;
}
export function GraphicDesignerCoverIllustration({ accentColor, animated, compact, label }: any) {
    return <ProfessionWorkflow profession="graphic-designer" accentColor={accentColor} animated={animated} compact={compact} label={label} />;
}
export function PhotographerCoverIllustration({ accentColor, animated, compact, label }: any) {
    return <ProfessionWorkflow profession="photographer" accentColor={accentColor} animated={animated} compact={compact} label={label} />;
}
export function BusinessOwnerCoverIllustration({ accentColor, animated, compact, label }: any) {
    return <ProfessionWorkflow profession="business-owner" accentColor={accentColor} animated={animated} compact={compact} label={label} />;
}
export function RealEstateAgentCoverIllustration({ accentColor, animated, compact, label }: any) {
    return <ProfessionWorkflow profession="real-estate-agent" accentColor={accentColor} animated={animated} compact={compact} label={label} />;
}
export function StudentCoverIllustration({ accentColor, animated, compact, label }: any) {
    return <ProfessionWorkflow profession="student" accentColor={accentColor} animated={animated} compact={compact} label={label} />;
}
export function HealthcareProfessionalCoverIllustration({ accentColor, animated, compact, label }: any) {
    return <ProfessionWorkflow profession="healthcare-professional" accentColor={accentColor} animated={animated} compact={compact} label={label} />;
}
export function ContentCreatorCoverIllustration({ accentColor, animated, compact, label }: any) {
    return <ProfessionWorkflow profession="content-creator" accentColor={accentColor} animated={animated} compact={compact} label={label} />;
}
export function GeneralProfessionalCoverIllustration({ accentColor, animated, compact, label }: any) {
    return <ProfessionWorkflow profession="general-professional" accentColor={accentColor} animated={animated} compact={compact} label={label} />;
}
export const PROFESSION_ILLUSTRATIONS = {
    freelancer: FreelancerCoverIllustration,
    "civil-engineer": CivilEngineerCoverIllustration,
    architect: ArchitectCoverIllustration,
    developer: DeveloperCoverIllustration,
    "graphic-designer": GraphicDesignerCoverIllustration,
    photographer: PhotographerCoverIllustration,
    "business-owner": BusinessOwnerCoverIllustration,
    "real-estate-agent": RealEstateAgentCoverIllustration,
    student: StudentCoverIllustration,
    "healthcare-professional": HealthcareProfessionalCoverIllustration,
    "content-creator": ContentCreatorCoverIllustration,
    "general-professional": GeneralProfessionalCoverIllustration
};
export function ProfessionIllustration({ profession, accentColor, animated, compact, label }: any) {
    const Illustration = PROFESSION_ILLUSTRATIONS[profession as keyof typeof PROFESSION_ILLUSTRATIONS];
    return <Illustration accentColor={accentColor} animated={animated} compact={compact} label={label} />;
}
