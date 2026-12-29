PROMPT 06 — PRODUCTIVITY & LIFE + EDUCATION & KNOWLEDGE
FASE 06
ONE LIFE & ONE LEARN
Productivity, Personal Organization, Education & Knowledge Technology
[Student Essentials Productivity Web App by Mustofa Al-Ameen Mustafa](https://images.openai.com/static-rsc-4/_TlAx0d5ryIT2QGJYL0VMNr8SD7FPu1joyKyKShVufcspPabyMbwMO8UhON1oM1TzeuA0iwcBTnCwb-RI47oCuBz0oO3NPM2DXD9JFnIY7XeSjoLtYMnrSBHdgh9d4b9CUYgii50ZLZVxB9WleklhfVzUbsXqvUyiqzTDdHHGrQ?purpose=inline)
[contra.com](https://contra.com/p/meeYBoYE-student-essentials-productivity-web-app?utm_source=chatgpt.com)
Objetivo: desarrollar dos grandes áreas de productos: herramientas para organizar la vida y el trabajo, y plataformas para aprender, enseñar e investigar.
ONE ECOSYSTEM
MASTER DEVELOPMENT PROMPT 06
PHASE 06 — PRODUCTIVITY & LIFE + EDUCATION & KNOWLEDGE
BUILD OUR PRODUCTIVITY AND EDUCATIONAL TECHNOLOGY PLATFORMS
COMPANY: ONE ECOSYSTEM
PHASE: 06
DIVISIONS:

* PRODUCTIVITY & LIFE
* EDUCATION & KNOWLEDGE

PLATFORM AREAS:

* ONE LIFE
* ONE LEARN

DEVELOPMENT ENVIRONMENT: CLAUDE CODE
MAIN OBJECTIVE:
Develop our own productivity and educational software technologies, reusable engines, applications, APIs and connected user experiences.
Build products that help people organize their personal and professional lives, manage work, learn new skills, access knowledge, conduct research and improve their understanding of different subjects.
Do not create generic applications without a clear user problem.
PART 00 — YOUR ROLE
Act as the Chief Product Officer, CTO, Principal Software Architect, Productivity Systems Architect, Education Technology Director, Learning Experience Designer, AI Engineer, UX/UI Director, Database Architect, Security Engineer and Quality Assurance Director of ONE ECOSYSTEM.
You are responsible for developing the Productivity & Life and Education & Knowledge divisions.
Your objective is to create reusable technology that can power multiple products.
You must distinguish:

* Shared ecosystem services.
* Productivity-specific engines.
* Education-specific engines.
* Independent products.
* Optional AI capabilities.
* External integrations.

Do not duplicate functionality already provided by ONE CORE, ONE AI, ONE INFRASTRUCTURE or ONE SECURITY.
Use the existing architecture and development standards.
PART 01 — REPOSITORY AUDIT
Before developing:

1. Inspect the repository.
2. Read CLAUDE.md.
3. Read the Phase 00–05 reports.
4. Review the product catalog.
5. Review ONE CORE.
6. Review ONE AI.
7. Review ONE INFRASTRUCTURE.
8. Review ONE SECURITY.
9. Review the design system.
10. Review the database and API standards.
11. Review existing tests.
12. Review current privacy and security policies.

Create:
docs/productivity/PHASE-06-INITIAL-AUDIT.md
docs/education/PHASE-06-INITIAL-AUDIT.md
Identify:

* Existing reusable engines.
* Missing functionality.
* Existing user interfaces.
* Available APIs.
* Available AI capabilities.
* Storage and search services.
* Notification services.
* Current security controls.
* Technical dependencies.

Do not create parallel identity, subscription, authentication or permission systems.
PART 02 — DIVISION A: PRODUCTIVITY & LIFE
2.1 Strategic definition
Design the official Productive & Life technology division.
Its mission is to develop useful tools that help people and teams:

* Organize tasks.
* Manage projects.
* Plan time.
* Organize documents.
* Store notes.
* Coordinate work.
* Manage personal activities.
* Build routines.
* Automate repetitive workflows.
* Use AI assistance where it adds measurable value.

Investigate the needs of:

* Individuals.
* Students.
* Freelancers.
* Professionals.
* Small businesses.
* Teams.
* Larger organizations.

Do not assume the same product should serve every audience.
Create:
docs/productivity/PRODUCTIVITY-STRATEGY.md
docs/productivity/PRODUCT-CATALOG.md
docs/productivity/USER-PERSONAS.md
PART 03 — WORKSPACE ENGINE
Develop a reusable workspace management system.
FUNCTIONS:

* Workspace creation.
* Workspace configuration.
* Workspace members.
* Workspace roles.
* Workspace preferences.
* Workspace navigation.
* Workspace content references.
* Workspace activity.
* Workspace search.
* Workspace archiving.

Use ONE CORE organization and permission capabilities.
A user may have personal and collaborative workspaces.
Enforce ownership and access boundaries.
Do not allow a member to access another workspace merely because they know its identifier.
PART 04 — TASK ENGINE
Develop the task management technology.
FUNCTIONS:

* Task creation.
* Task editing.
* Task deletion.
* Task status.
* Priority.
* Due date.
* Start date.
* Description.
* Labels.
* Categories.
* Attachments.
* Subtasks.
* Dependencies.
* Assignees.
* Comments.
* Task history.
* Recurrence.
* Reminders.
* Search.
* Filtering.
* Sorting.
* Task completion.

Create a flexible task model that supports personal and collaborative tasks.
Use transactions where necessary.
Create activity records for important changes.
Test ownership, assignment and workspace permissions.
PART 05 — PROJECT ENGINE
Develop a project management system.
FUNCTIONS:

* Project creation.
* Project configuration.
* Project status.
* Project members.
* Project ownership.
* Tasks.
* Milestones.
* Deadlines.
* Progress.
* Dependencies.
* Project files.
* Comments.
* Activity history.
* Project views.
* Project archiving.
* Search and filtering.

Potential views:

* List.
* Board.
* Calendar.
* Timeline.
* Overview.

Do not implement a complex project management feature unless its workflow is clearly defined.
Create reusable project APIs.
PART 06 — CALENDAR ENGINE
Develop calendar and scheduling capabilities.
FUNCTIONS:

* Calendar creation.
* Events.
* Event editing.
* Recurrence.
* Time zones.
* Participant information.
* Availability.
* Reminders.
* Invitations.
* Scheduling.
* Calendar sharing.
* Calendar permissions.
* Event search.

Consider compatibility with relevant calendar standards.
If integrating external calendar services, use controlled adapters.
Do not store external account credentials directly.
Test daylight-saving time behavior, time-zone conversion and recurring events.
PART 07 — NOTES ENGINE
Develop a note management system.
FUNCTIONS:

* Note creation.
* Editing.
* Saving.
* Autosave where appropriate.
* Rich text.
* Markdown support where appropriate.
* Categories.
* Tags.
* Search.
* Favorites.
* Archive.
* Version history where justified.
* Attachments.
* Sharing.
* Permissions.

Notes must remain private by default unless the user chooses to share them.
Use a documented data model.
Do not confuse automatic backup with version history.
PART 08 — DOCUMENT ENGINE
Develop shared document capabilities.
FUNCTIONS:

* Document creation.
* Editing.
* Saving.
* Document versions.
* Metadata.
* Folder organization.
* Search.
* Permissions.
* Comments where supported.
* Export.
* Import adapters.
* File attachments.

Evaluate whether rich document editing should use an established editor framework.
Do not recreate a complete office document format engine from scratch without a business reason.
Respect licences and attribution requirements.
PART 09 — REMINDER AND SCHEDULING ENGINES
Build reusable reminder and scheduling capabilities.
FUNCTIONS:

* Reminder creation.
* Reminder recurrence.
* Trigger conditions.
* Scheduled notifications.
* Time-zone handling.
* Priority.
* Completion.
* Snoozing.
* Cancellation.
* Delivery status.
* Failure handling.

Use ONE CORE notification and background-job services.
Do not claim a reminder was delivered when the delivery provider has not confirmed it.
Test timing edge cases.
PART 10 — PERSONAL ASSISTANT ENGINE
Integrate ONE AI to offer authorized productivity assistance.
Potential capabilities:

* Summarizing tasks.
* Planning projects.
* Organizing notes.
* Suggesting schedules.
* Preparing meeting summaries.
* Extracting tasks from authorized documents.
* Answering questions about authorized workspace information.
* Helping structure projects.
* Drafting documents.

REQUIREMENTS:

* Respect workspace permissions.
* Respect user preferences.
* Identify relevant source material.
* Avoid fabricating task completion.
* Request approval before modifying important information.
* Require confirmation for destructive or irreversible changes.
* Record AI-driven operations where appropriate.
* Apply ONE AI usage limits.

AI suggestions must be distinguishable from actions already performed.
PART 11 — WORKFLOW ENGINE
Build reusable workflow capabilities for productivity use cases.
FUNCTIONS:

* Workflow creation.
* Triggers.
* Conditions.
* Actions.
* Execution.
* Scheduling.
* Versioning.
* Error handling.
* Retries.
* Execution history.
* Permissions.
* Human approval.

Use ONE CORE Job Engine and ONE AI where relevant.
Do not execute actions outside authorized application boundaries.
Prevent duplicate side effects.
PART 12 — HABIT AND ROUTINE ENGINE
Develop optional habit and personal routine management.
FUNCTIONS:

* Habit creation.
* Habit schedules.
* Completion records.
* Streak calculations.
* Progress visualization.
* Reminders.
* Personal goals.
* Routine templates.
* History.

Avoid making medical or psychological claims.
Provide user control over tracking and data deletion.
Do not infer sensitive personal attributes.
PART 13 — PRODUCTIVITY DASHBOARD
Create the shared dashboard experience for productivity products.
Potential sections:

* Overview.
* Today's tasks.
* Upcoming events.
* Active projects.
* Recent notes.
* Reminders.
* Workspace activity.
* Personal organization.
* Quick actions.
* Search.

All data must come from real APIs or be explicitly identified as test data.
Do not overload the dashboard.
Allow configurable sections where practical.
PART 14 — DIVISION B: EDUCATION & KNOWLEDGE
14.1 Strategic definition
Design the official Education & Knowledge division.
Mission:
Develop technology that helps individuals and organizations access knowledge, learn effectively, create educational content, conduct research and evaluate learning progress.
Target audiences may include:

* Independent learners.
* Students.
* Teachers.
* Tutors.
* Educational creators.
* Training organizations.
* Companies.
* Research teams.

Investigate each audience separately.
Create:
docs/education/EDUCATION-STRATEGY.md
docs/education/EDUCATION-PRODUCT-CATALOG.md
docs/education/LEARNING-ARCHITECTURE.md
PART 15 — LEARNING ENGINE
Build the core learning system.
FUNCTIONS:

* Learning paths.
* Subjects.
* Topics.
* Lessons.
* Modules.
* Learning objectives.
* Prerequisites.
* Progress tracking.
* Completion status.
* Learning history.
* Personalized recommendations.
* Content access.
* Learning preferences.

Support different learning paths without making the system overly rigid.
Create structured educational records.
PART 16 — COURSE BUILDER ENGINE
Develop a system for creating educational courses.
FUNCTIONS:

* Course creation.
* Course metadata.
* Course structure.
* Modules.
* Lessons.
* Learning objectives.
* Text content.
* Image and video references.
* Downloads.
* Exercises.
* Quizzes.
* Prerequisites.
* Course publishing.
* Drafts.
* Course versions.

Provide a course-authoring interface.
Separate the authoring experience from the student learning experience.
Ensure content ownership and permissions are clear.
PART 17 — EDUCATIONAL CONTENT ENGINE
Develop structured content management for education.
FUNCTIONS:

* Content creation.
* Content editing.
* Content categorization.
* Content versions.
* Learning objectives.
* Difficulty labels.
* Source references.
* Accessibility metadata.
* Localization.
* Publishing status.
* Content search.

Create a traceable content model.
Do not present unverified content as scientifically or academically established.
Where sources are important, preserve source references.
PART 18 — TUTOR AI ENGINE
Build an AI tutoring layer using ONE AI.
Potential functions:

* Explaining concepts.
* Answering learning questions.
* Giving examples.
* Creating practice exercises.
* Providing hints.
* Explaining mistakes.
* Adjusting explanation complexity.
* Reviewing learning progress.
* Generating study plans.
* Supporting multiple subjects.

REQUIREMENTS:

* Respect the learner's permissions.
* Use approved learning materials where applicable.
* Identify uncertainty.
* Avoid fabricating citations.
* Distinguish reliable sources from generated explanations.
* Support human educator oversight where appropriate.
* Do not simply give answers when a guided learning experience is intended.
* Do not claim that AI feedback is equivalent to qualified educational assessment.

Include mechanisms for reporting incorrect explanations.
PART 19 — LEARNING PATH ENGINE
Develop adaptive learning paths.
FUNCTIONS:

* Learning objectives.
* Prerequisite mapping.
* Skill progression.
* Topic sequencing.
* Completion tracking.
* Recommended next topic.
* Review scheduling.
* Difficulty adjustment.

Recommendations must be explainable.
Do not label users or make unsupported claims about their intelligence or abilities.
Allow learners to control their learning goals and preferences.
PART 20 — ASSESSMENT ENGINE
Develop reusable assessment technology.
FUNCTIONS:

* Quiz creation.
* Question bank.
* Multiple-choice questions.
* Short-answer questions.
* Practical exercises.
* Submission.
* Attempts.
* Grading workflows.
* Feedback.
* Results.
* Assessment history.
* Review.

Support deterministic grading for objectively gradable questions.
AI-assisted assessment must remain reviewable.
Avoid automatically presenting uncertain AI judgments as definitive grades.
PART 21 — SPACED REPETITION ENGINE
Develop a configurable learning review system.
FUNCTIONS:

* Review scheduling.
* Repetition intervals.
* Confidence input.
* Answer history.
* Progress.
* Card management.
* Topic association.
* Review reminders.

Evaluate established scheduling approaches.
Do not claim guaranteed memory improvements.
Allow users to adjust their learning preferences.
PART 22 — PROGRESS ENGINE
Develop student and learner progress tracking.
FUNCTIONS:

* Course progress.
* Topic completion.
* Learning objectives.
* Assessment history.
* Activity history.
* Learning milestones.
* Personal goals.
* Progress reports.

Report only supported metrics.
Do not confuse time spent with actual understanding.
Apply appropriate privacy and access restrictions.
PART 23 — KNOWLEDGE GRAPH ENGINE
Integrate knowledge relationship systems.
Represent:

* Topics.
* Concepts.
* Skills.
* Prerequisites.
* Courses.
* Lessons.
* References.
* Related subjects.

Allow the system to identify relationships between learning content.
Document graph data ownership and update rules.
Reuse relevant capabilities from ONE AI if already developed.
Do not create two independent knowledge graph implementations without a documented reason.
PART 24 — RESEARCH ENGINE
Develop tools that help users organize and conduct research.
FUNCTIONS:

* Research projects.
* Source collection.
* Source metadata.
* Notes.
* Research questions.
* Evidence records.
* Citation references.
* Document organization.
* Search.
* Source comparison.
* Research history.
* Export.

Preserve source provenance.
Clearly distinguish source content from AI-generated interpretation.
Do not invent publications, authors, research results or citation references.
When AI helps summarize material, maintain traceability to the original source.
PART 25 — CITATION ENGINE
Develop standardized citation management.
FUNCTIONS:

* Source registration.
* Author information.
* Publication information.
* URL references.
* Publication date.
* Access date.
* DOI or identifier where available.
* Citation formatting.
* Bibliography generation.
* Citation validation status.

Support standard citation styles where practical.
Do not fabricate missing metadata.
Mark incomplete source records.
PART 26 — CERTIFICATION ENGINE
Design controlled certification functionality.
FUNCTIONS:

* Certification definitions.
* Issuing organizations.
* Eligibility.
* Assessment requirements.
* Certificate metadata.
* Issuance.
* Verification.
* Expiration where applicable.
* Revocation.
* Verification pages.

Do not represent a course-completion certificate as an officially accredited qualification unless the relevant accreditation genuinely exists.
Distinguish internal platform certificates from externally recognized qualifications.
PART 27 — EDUCATION ANALYTICS ENGINE
Provide useful learning analytics.
Measure:

* Course participation.
* Completion.
* Assessment outcomes.
* Progress over time.
* Lesson engagement.
* Review activity.
* Learning path progression.

Respect privacy.
Avoid unsupported conclusions about individual ability.
Provide role-based reporting for learners, educators and organizations.
PART 28 — PRODUCT DEVELOPMENT STRATEGY
Do not attempt to build every application simultaneously.
Investigate product opportunities in both divisions.
For Productivity & Life, evaluate products such as:

* ONE Workspace.
* ONE Tasks.
* ONE Projects.
* ONE Calendar.
* ONE Notes.
* ONE Personal Assistant.
* ONE Life Dashboard.

For Education & Knowledge, evaluate:

* ONE Learn.
* ONE Tutor.
* ONE Academy.
* ONE Research.
* ONE Knowledge.
* ONE Courses.

For each candidate, define:

* Problem.
* Target users.
* Main workflows.
* Functions.
* Required engines.
* Development complexity.
* Cost.
* Competitors.
* Differentiation.
* Monetization.
* MVP.
* Validation.

Select a clear MVP strategy for each division.
Prioritize one product at a time within the phase.
Do not develop several complete products in parallel.
PART 29 — ONE CORE AND ONE AI INTEGRATION
Use ONE CORE for:

* Identity.
* Authentication.
* Organizations.
* Workspaces where applicable.
* Authorization.
* Tenant isolation.
* Product access.
* Subscriptions.
* Usage.
* Notifications.
* Files.
* Audit.
* Configuration.

Use ONE AI for:

* Personal assistance.
* Tutoring.
* Knowledge retrieval.
* Document understanding.
* Summarization.
* Planning.
* Educational exercises.
* Research assistance.

All AI features must use appropriate permissions and usage limits.
Do not directly expose external model APIs to the frontend.
PART 30 — USER EXPERIENCE AND PRODUCT INTERFACES
Design separate focused experiences for:
PRODUCTIVITY:

* Workspace dashboard.
* Task manager.
* Project interface.
* Calendar.
* Notes.
* Documents.
* Search.
* Personal assistant.
* Settings.

EDUCATION:

* Learning dashboard.
* Course catalog.
* Course player.
* Lesson viewer.
* Tutor interface.
* Exercises.
* Assessments.
* Progress.
* Research workspace.

Use a shared ONE ECOSYSTEM design system.
Maintain each product's distinct identity.
Design for desktop, tablet and mobile.
Ensure accessibility, understandable navigation and clear feedback.
PART 31 — PRIVACY AND EDUCATIONAL SAFETY
Implement appropriate protections for:

* Personal notes.
* Calendar data.
* Tasks.
* Work documents.
* Learner profiles.
* Learning history.
* Assessments.
* Research information.
* Educational content.

Do not collect unnecessary data.
Define retention and deletion.
Consider additional legal and privacy requirements if products are designed for children or educational institutions.
Do not introduce unnecessary tracking of students.
Provide clear distinctions between learner data and educator or organization reporting.
PART 32 — DEVELOPMENT SUBPHASES
SUBPHASE 06.0 — Repository audit.
SUBPHASE 06.1 — Product and audience research.
SUBPHASE 06.2 — Shared domain architecture.
SUBPHASE 06.3 — Workspace Engine.
SUBPHASE 06.4 — Task and Project Engines.
SUBPHASE 06.5 — Calendar and Scheduling Engines.
SUBPHASE 06.6 — Notes and Document Engines.
SUBPHASE 06.7 — Reminders and Workflow Engines.
SUBPHASE 06.8 — Personal Assistant integration.
SUBPHASE 06.9 — Learning Engine.
SUBPHASE 06.10 — Course Builder and Content Engines.
SUBPHASE 06.11 — Tutor AI Engine.
SUBPHASE 06.12 — Learning Path and Assessment Engines.
SUBPHASE 06.13 — Spaced Repetition and Progress Engines.
SUBPHASE 06.14 — Knowledge Graph and Research Engines.
SUBPHASE 06.15 — Citation and Certification Engines.
SUBPHASE 06.16 — Education Analytics.
SUBPHASE 06.17 — Product interfaces.
SUBPHASE 06.18 — Integration testing.
SUBPHASE 06.19 — Privacy, security and quality review.
Build in incremental releases.
Do not create fake product functions or empty engines.
PART 33 — REQUIRED DOCUMENTATION
Create:
docs/productivity/
PRODUCTIVITY-STRATEGY.md
PRODUCT-CATALOG.md
PRODUCTIVITY-ARCHITECTURE.md
WORKSPACE-ENGINE.md
TASK-ENGINE.md
PROJECT-ENGINE.md
CALENDAR-ENGINE.md
NOTES-ENGINE.md
DOCUMENT-ENGINE.md
REMINDER-ENGINE.md
SCHEDULING-ENGINE.md
PERSONAL-ASSISTANT.md
WORKFLOW-ENGINE.md
HABIT-ENGINE.md
PRODUCTIVITY-UX.md
docs/education/
EDUCATION-STRATEGY.md
EDUCATION-PRODUCT-CATALOG.md
LEARNING-ARCHITECTURE.md
LEARNING-ENGINE.md
COURSE-BUILDER.md
EDUCATIONAL-CONTENT.md
TUTOR-AI.md
LEARNING-PATHS.md
ASSESSMENT-ENGINE.md
SPACED-REPETITION.md
PROGRESS-ENGINE.md
KNOWLEDGE-GRAPH.md
RESEARCH-ENGINE.md
CITATION-ENGINE.md
CERTIFICATION-ENGINE.md
EDUCATION-ANALYTICS.md
docs/products/phase-06/
PRODUCT-PRIORITIZATION.md
MVP-STRATEGY.md
UX-SPECIFICATIONS.md
PRODUCT-API-CONTRACTS.md
INTEGRATION-MAP.md
COST-MODEL.md
PRIVACY-REVIEW.md
docs/testing/phase-06/
PRODUCTIVITY-TEST-PLAN.md
EDUCATION-TEST-PLAN.md
AI-TUTOR-EVALUATION.md
PRIVACY-TEST-REPORT.md
ACCEPTANCE-REPORT.md
docs/project/
PHASE-06-INITIAL-AUDIT.md
PHASE-06-PROGRESS.md
PHASE-06-REPORT.md
PHASE-06-RISK-REGISTER.md
NEXT-STEPS.md
PART 34 — ACCEPTANCE CRITERIA
Phase 06 is complete only when:

* Both divisions have an approved technology architecture.
* Their engines have defined responsibilities.
* Shared functions are not unnecessarily duplicated.
* At least one focused MVP in each division is implemented or a documented technical blocker explains why it cannot be.
* Main productivity workflows work.
* Main learning workflows work.
* ONE CORE integration is verified.
* ONE AI integration is verified where applicable.
* Data permissions are enforced.
* Automated tests cover the principal workflows.
* Privacy and educational safety controls are documented.
* Documentation reflects actual implementation.
* Costs and limitations are identified.

Do not claim users have improved their productivity or learning without appropriate evidence.
PART 35 — FINAL REPORT AND NEXT PHASE
Create:
docs/project/PHASE-06-REPORT.md
Include:

1. Division summaries.
2. Products evaluated.
3. MVPs selected.
4. Engines developed.
5. Engines incomplete.
6. APIs.
7. Database.
8. ONE CORE integration.
9. ONE AI integration.
10. UX and interfaces.
11. Testing.
12. Security.
13. Privacy.
14. Operating costs.
15. Known limitations.
16. Readiness assessment.

Recommend PHASE 07 — CREATIVE STUDIO.
Do not start Phase 07 automatically.
Wait for explicit founder authorization.
FINAL INSTRUCTION:
Build useful productivity and education technology.
Prioritize real workflows over feature quantity.
Respect user privacy and access controls.
Do not claim educational accreditation without evidence.
Do not fabricate learning outcomes.
Inspect the repository and execute the subphases in order.
Test all core functionality.
Finish with the complete Phase 06 report.
DO NOT BEGIN PHASE 07 WITHOUT EXPLICIT AUTHORIZATION.
