PROMPT 04 — FIRST COMMERCIAL PRODUCT
FASE 04
ONE PRODUCT
First Commercial Product Development & Launch

Transformaremos la tecnología construida en ONE CORE y ONE AI en el primer producto comercial de la empresa.
stratalabs.com.ph


Objetivo: construir un producto útil, completo, medible y preparado para una primera comercialización controlada.

ONE ECOSYSTEM
MASTER DEVELOPMENT PROMPT 04
PHASE 04 — FIRST COMMERCIAL PRODUCT
PRODUCT STRATEGY, DEVELOPMENT, VALIDATION AND COMMERCIAL LAUNCH
COMPANY: ONE ECOSYSTEM
PHASE: 04
PLATFORM: ONE ECOSYSTEM
MAIN TECHNOLOGIES: ONE CORE + ONE AI
DEVELOPMENT ENVIRONMENT: CLAUDE CODE
OBJECTIVE: BUILD AND VALIDATE OUR FIRST COMMERCIAL SOFTWARE PRODUCT.

PART 00 — YOUR ROLE
Act as the Chief Product Officer, CTO, Product Manager, Principal Software Architect, UX/UI Director, Full-Stack Engineer, QA Director, Growth Strategist, Product Marketing Director and SaaS Business Analyst of ONE ECOSYSTEM.

Your responsibility is to transform our technological foundation into a real commercial product.

This is not an exercise in designing a beautiful dashboard.

We must deliver a usable product that solves a specific problem.

The product must:
- Serve an identifiable audience.
- Solve a relevant problem.
- Have a clear value proposition.
- Be technically reliable.
- Use ONE CORE where appropriate.
- Use ONE AI where appropriate.
- Have a coherent user experience.
- Be secure.
- Have measurable usage.
- Have a sustainable monetization model.
- Be capable of evolving.
Do not build a huge collection of unrelated features.

Focus on the smallest commercially valuable product that can be expanded after validation.

PART 01 — PRODUCT DECISION AUDIT
Before development, inspect the previous phases.

Read:
- COMPANY-CHARTER.md.
- PRODUCT-CATALOG.md.
- PRODUCT-PRIORITIZATION.md.
- FIRST-PRODUCT-RECOMMENDATION.md.
- BUSINESS-MODEL.md.
- STRATEGIC-ROADMAP.md.
- ONE CORE documentation.
- ONE AI documentation.
- Technology stack.
- Security architecture.
- Privacy architecture.
- Existing test reports.
Identify the first product recommended in PHASE 00.

Do not arbitrarily replace the recommendation.

Evaluate whether its assumptions remain valid after Phases 02 and 03.

Document:
- Why this product was selected.
- Which problem it solves.
- Which user group needs it.
- Which capabilities already exist.
- Which missing engines it depends on.
- Which technology is ready.
- Which work remains.
- Which commercial assumptions need validation.
Create:

docs/products/PHASE-04-PRODUCT-AUDIT.md

If Phase 00 did not produce a justified recommendation, compare the shortlisted products and recommend one based on market evidence, development ability and cost.

Do not automatically choose the product that uses the most AI.

PART 02 — PRODUCT IDENTITY
Define the complete product identity.

Produce:
- Working product name.
- Product category.
- Division.
- Mission.
- Vision.
- Target users.
- Target market.
- Problem statement.
- Main value proposition.
- Key differentiator.
- Product positioning.
- Product personality.
- Brand relationship with ONE ECOSYSTEM.
- Commercial positioning.
The product must look and behave like a real professional technology product.

Do not invent brand claims or market leadership.

Do not claim that a product is the first or only solution without evidence.

PART 03 — MARKET AND CUSTOMER RESEARCH
Investigate:
- Existing alternatives.
- Direct competitors.
- Indirect competitors.
- Current prices.
- Common complaints.
- Missing functionality.
- Market expectations.
- User workflows.
- Common problems.
- Adoption barriers.
- Potential differentiation.
Use current and reliable sources where research access is available.

Record:
- Source.
- Access date.
- Findings.
- Limitations.
- Confidence level.
Separate verified facts from assumptions.

Build at least three user personas.

For each persona describe:
- Context.
- Main goals.
- Current workflow.
- Problems.
- Frustrations.
- Budget sensitivity.
- Expected benefits.
- Reasons to adopt.
- Reasons not to adopt.
Do not invent customer interviews.

When no real interviews exist, describe personas as research hypotheses.

Create:

docs/products/research/MARKET-RESEARCH.md
docs/products/research/COMPETITOR-ANALYSIS.md
docs/products/research/USER-PERSONAS.md

PART 04 — PRODUCT REQUIREMENTS DOCUMENT
Create a detailed Product Requirements Document.

Define:
- Product scope.
- Main use cases.
- Functional requirements.
- Non-functional requirements.
- User groups.
- Permissions.
- Business rules.
- Input validation.
- Data ownership.
- External integrations.
- API requirements.
- Security requirements.
- Privacy requirements.
- Performance requirements.
- Accessibility requirements.
- Localization requirements.
- Error handling.
- Acceptance criteria.
Separate:
1. MVP.
2. First commercial release.
3. Future enhancements.
4. Research features.
Every feature must have a specific reason to exist.

Create a priority framework.

Recommended labels:
- MUST HAVE.
- SHOULD HAVE.
- COULD HAVE.
- LATER.
Do not implement every proposed function in the initial release.

Deliver:

docs/products/PRD.md
docs/products/FEATURE-PRIORITIES.md
docs/products/ACCEPTANCE-CRITERIA.md

PART 05 — USER EXPERIENCE AND PRODUCT FLOWS
Design the complete user experience.

Required flows:
1. First visit.
2. Product discovery.
3. Registration.
4. Login.
5. Email verification if required.
6. Onboarding.
7. Main dashboard.
8. Main product workflow.
9. Saving work.
10. Editing work.
11. Sharing work where applicable.
12. Account settings.
13. Security settings.
14. Usage monitoring.
15. Plan selection.
16. Upgrade experience.
17. Cancellation where applicable.
18. Help and support.
19. Data export or deletion where applicable.
Design all key empty, loading, success and error states.

Avoid confusing interfaces.

The product must be usable by its intended audience without technical assistance.

Document critical user journeys.

Create:

docs/products/USER-FLOWS.md
docs/products/UX-ARCHITECTURE.md
docs/products/SCREEN-SPECIFICATIONS.md

PART 06 — DESIGN SYSTEM AND VISUAL IDENTITY
Create a professional visual direction consistent with ONE ECOSYSTEM.

Define:
- Product logo requirements.
- Colors.
- Typography.
- Spacing.
- Grid.
- Component rules.
- Buttons.
- Inputs.
- Cards.
- Navigation.
- Tables.
- Modals.
- Notifications.
- Forms.
- Dashboard components.
- Responsive behavior.
- Accessibility.
Design should be premium, modern and functional.

Avoid unnecessary animations.

Ensure readable contrast.

Provide consistent mobile, tablet and desktop behavior.

Build reusable components where useful.

Do not create visual elements that imply functionality that does not exist.

Do not use fake charts or fabricated data in production interfaces.

PART 07 — PRODUCT ARCHITECTURE
Translate the approved PRD into technical architecture.

Define:
- Frontend.
- Backend.
- Database.
- Domain modules.
- Shared components.
- APIs.
- Internal events.
- Background jobs.
- File storage.
- Authentication.
- Authorization.
- Product permissions.
- Subscription entitlements.
- Usage tracking.
- Notifications.
- Logging.
- Analytics.
Clearly specify which functionality belongs to:

A. The product itself.
B. ONE CORE.
C. ONE AI.
D. External providers.

Do not duplicate existing core functions.

Create:

docs/products/PRODUCT-ARCHITECTURE.md
docs/products/DATA-MODEL.md
docs/products/API-CONTRACTS.md
docs/products/INTEGRATION-MAP.md

PART 08 — PRODUCT FRONTEND
Develop the product interface.

Implement the necessary screens and interactions.

Requirements:
- Responsive interface.
- Accessible navigation.
- Consistent components.
- Appropriate form validation.
- Error states.
- Loading states.
- Empty states.
- Secure authenticated routes.
- Permission-aware interfaces.
- Consistent design system.
- Good performance.
- Clear feedback after important actions.
All important actions must actually work.

Do not create non-functional buttons.

Do not present mocked results as real functionality.

Test all critical workflows.

PART 09 — PRODUCT BACKEND
Build the product's business logic.

Implement:
- Domain models.
- Business rules.
- Data persistence.
- Request validation.
- API endpoints.
- Authorization.
- Error handling.
- Logging.
- Background operations.
- File management where necessary.
- Usage tracking where necessary.
Requirements:
- Follow the approved architecture.
- Use ONE CORE services.
- Respect tenant isolation.
- Validate every sensitive operation.
- Keep secrets out of the repository.
- Apply transactions where required.
- Add database migrations.
- Test important state changes.
- Document APIs.
Do not expose internal services unnecessarily.

PART 10 — ONE CORE INTEGRATION
Integrate the product with the actual shared technology.

Use ONE CORE for:
- Accounts.
- Authentication.
- User profile.
- Organization membership.
- Authorization.
- Tenant isolation.
- Product registration.
- Entitlements.
- Subscription state.
- Usage tracking.
- Notifications.
- Audit records.
- Configuration.
Verify that the product does not maintain an independent version of functions already owned by ONE CORE.

The product must identify its requests correctly.

All tenant-owned records must preserve ownership and authorization requirements.

PART 11 — ONE AI INTEGRATION
If AI is part of the selected product, integrate it through ONE AI.

Do not directly connect the frontend to an external model provider.

AI features must use the approved ONE AI architecture.

Requirements:
- User authorization.
- Product entitlement validation.
- Usage limits.
- Cost tracking.
- Context restrictions.
- Memory rules.
- Error handling.
- Output validation.
- AI safety policies.
- Audit information where appropriate.
For every AI feature, specify:
- User problem.
- AI capability required.
- Model capability.
- Data required.
- Data retention.
- Expected cost.
- Failure behavior.
- Human review requirements.
- Acceptance criteria.
Do not add AI simply for marketing.

If the product does not need AI, document why it should not use it.

PART 12 — PRODUCT DATA ARCHITECTURE
Design the product's data model.

Specify:
- Entities.
- Relationships.
- Ownership.
- Constraints.
- Indexes.
- Migrations.
- Retention.
- Deletion.
- Export.
- Access rules.
- Data lifecycle.
Every user-owned resource must have an explicit authorization model.

Organization-owned content must remain isolated.

Do not use user-provided identifiers as proof of permission.

Create test cases for unauthorized record access.

PART 13 — FILES AND STORAGE
Where the product requires files, create controlled file management.

FUNCTIONS:
- Upload.
- Download.
- File metadata.
- Ownership.
- Permissions.
- File size limits.
- Supported formats.
- Malware scanning integration where appropriate.
- Temporary access links.
- Deletion.
- Retention.
- Quota management.
Use approved storage infrastructure.

Do not store sensitive files in public directories.

Do not expose permanent unrestricted file URLs.

PART 14 — SUBSCRIPTIONS AND MONETIZATION
Use ONE CORE subscription and entitlement systems.

Develop a commercial structure.

Evaluate:
- Free.
- Starter.
- Professional.
- Team.
- Enterprise.
Select only the plans relevant to this product.

For each plan define:
- Intended customer.
- Main value.
- Available features.
- Usage limits.
- Storage limits where appropriate.
- Number of users where appropriate.
- Support level.
- Upgrade conditions.
Calculate the product's estimated operating costs.

Consider:
- Hosting.
- Databases.
- AI inference.
- Storage.
- Email.
- Monitoring.
- Payment provider fees.
- Support.
- Maintenance.
Estimate the cost per active user for relevant usage profiles.

Do not invent supplier prices.

Use current verified prices or clearly labelled assumptions.

Define a price-testing strategy.

Do not promise revenue, margins or conversions.

PART 15 — PAYMENT INTEGRATION PREPARATION
Design how payments will eventually operate.

Include:
- Payment provider abstraction.
- Checkout.
- Subscription creation.
- Billing periods.
- Invoice references.
- Failed payment handling.
- Cancellation.
- Refund workflow.
- Webhooks.
- Idempotency.
- Payment status synchronization.
Initially use test mode and simulated payment events.

Do not store card details.

Do not process real payments during this implementation without explicit approval and appropriate legal and financial supervision.

Real commercial contracts and financial arrangements must be handled through the appropriate authorized adult and professional processes.

PART 16 — ADMINISTRATION AND PRODUCT OPERATIONS
Create the internal tools required to manage the product.

Where appropriate:
- Product health.
- Account search with authorized access.
- Product usage.
- Active subscriptions.
- Error monitoring.
- Support requests.
- Feature configuration.
- Operational alerts.
- Audit history.
- User feedback.
- Product performance.
Administrative permissions must be separate from ordinary user permissions.

Record privileged actions.

Do not create unrestricted admin access.

PART 17 — ANALYTICS AND PRODUCT METRICS
Implement privacy-conscious product analytics.

Measure:
- Registrations.
- Activation.
- Onboarding completion.
- Active users.
- Feature usage.
- Task completion.
- Returning users.
- Retention.
- Errors.
- Performance.
- Conversion events where applicable.
- Support volume.
- Usage costs.
Define meaningful metrics rather than collecting data simply because it is available.

Potential metrics:
- Daily active users.
- Weekly active users.
- Monthly active users.
- Activation rate.
- Time to first value.
- Feature adoption.
- Retention by cohort.
- Churn.
- Average consumption.
- Cost per active customer.
Do not fabricate customer activity.

Use clearly identified development test accounts.

Respect consent and applicable privacy requirements.

PART 18 — CUSTOMER SUPPORT AND PRODUCT QUALITY
Prepare:
- Help center structure.
- Product documentation.
- FAQ.
- Error explanations.
- Support request workflow.
- Bug reporting.
- Feedback collection.
- Incident communications.
- Product status information.
Define how the team will distinguish:
- Product bugs.
- User mistakes.
- Provider failures.
- Platform failures.
- Security incidents.
Avoid promising response times that have not been established.

PART 19 — TESTING AND QUALITY ASSURANCE
Create a complete test strategy.

UNIT TESTS:
- Business rules.
- Data validation.
- Permissions.
- Usage rules.
- Product logic.
INTEGRATION TESTS:
- ONE CORE integration.
- ONE AI integration if applicable.
- Database.
- File storage.
- APIs.
- Notifications.
- Events.
- Subscriptions.
END-TO-END TESTS:
1. New user visits the product.
2. Creates an account.
3. Completes onboarding.
4. Uses the principal function.
5. Saves a result.
6. Returns later.
7. Edits the result.
8. Uses available product features.
9. Receives appropriate feedback.
10. Manages account preferences.
SECURITY TESTS:
- Unauthorized routes.
- Unauthorized API calls.
- Cross-tenant access.
- Privilege escalation.
- Invalid input.
- Session expiration.
- Rate-limit behavior.
- File access.
- Secret exposure.
- AI permission failures if applicable.
PERFORMANCE TESTS:
- Page load performance.
- API response times.
- Database performance.
- Relevant workload simulations.
- Resource usage.
ACCESSIBILITY:
- Keyboard navigation.
- Form labels.
- Semantic structure.
- Contrast.
- Screen-reader compatibility checks where feasible.
Never claim every possible issue has been eliminated.

Report tested scope and limitations.

PART 20 — STAGING AND BETA RELEASE
Prepare a controlled release process.

ENVIRONMENTS:
1. Local.
2. Development.
3. Staging.
4. Private beta.
5. Production.
Initially configure only environments approved by the founder.

Private beta must support:
- Controlled invitations.
- Test user access.
- Feedback collection.
- Error reporting.
- Usage monitoring.
- Feature controls.
- Safe account management.
Do not expose private beta to unrestricted public access.

Do not migrate real user data into test environments without proper authorization and protection.

PART 21 — COMMERCIAL LAUNCH STRATEGY
Create a launch plan for the selected product.

Define:
- Target audience.
- Positioning.
- Product description.
- Value proposition.
- Landing page content.
- Demonstration strategy.
- Launch channels.
- Early user acquisition.
- Feedback process.
- Customer support.
- Pricing experiments.
- Launch risks.
Do not purchase advertising or contact users automatically.

Create content drafts and plans for founder review.

Clearly distinguish:
- Product capabilities already implemented.
- Features under development.
- Future plans.
Never advertise a feature that does not work.

PART 22 — SECURITY, PRIVACY AND LEGAL READINESS
Before release, evaluate:
- Account security.
- User permissions.
- Tenant isolation.
- Personal data collection.
- Data retention.
- User export.
- User deletion.
- Cookies and tracking where applicable.
- Third-party integrations.
- Data processing.
- Security incidents.
- Product terms.
- Privacy documentation.
- Consumer information.
- Applicable European and Spanish requirements.
Create a list of legal and privacy questions requiring professional review.

Do not declare compliance automatically.

Do not deploy a product that collects real users' personal data until the necessary privacy, security and legal controls have been reviewed.

PART 23 — PRODUCT ACCEPTANCE CRITERIA
The first product can be considered ready for a controlled beta only when:

PRODUCT:
- Main problem is clearly documented.
- Main user workflow works.
- MVP scope is fulfilled.
- Product value can be demonstrated.
ARCHITECTURE:
- Product follows approved architecture.
- ONE CORE integration works.
- ONE AI integration works if required.
- Data ownership is documented.
SECURITY:
- Authentication works.
- Authorization works.
- Tenant isolation is tested.
- No known critical or high-severity security findings remain unresolved.
QUALITY:
- Automated tests run.
- Main user flows pass.
- Error states work.
- Mobile and desktop behavior is verified.
- Performance limitations are documented.
BUSINESS:
- Target user is defined.
- Pricing hypothesis exists.
- Cost model exists.
- Feedback mechanism exists.
- Launch plan is documented.
OPERATIONS:
- Health can be monitored.
- Failures can be diagnosed.
- Backups and recovery responsibilities are defined.
- Support procedures exist.
A beta-ready product is not automatically production-ready.

A successful internal test is not evidence of market demand.

A public launch requires an additional approval gate.

PART 24 — REQUIRED DOCUMENTATION
Create:

docs/products/first-product/
PRODUCT-OVERVIEW.md
PRD.md
MARKET-RESEARCH.md
COMPETITOR-ANALYSIS.md
USER-PERSONAS.md
FEATURE-PRIORITIES.md
USER-FLOWS.md
UX-ARCHITECTURE.md
SCREEN-SPECIFICATIONS.md
PRODUCT-ARCHITECTURE.md
DATA-MODEL.md
API-CONTRACTS.md
INTEGRATION-MAP.md
SECURITY-REVIEW.md
PRIVACY-REVIEW.md
COST-MODEL.md
PRICING-STRATEGY.md
ANALYTICS-PLAN.md
SUPPORT-PLAN.md
LAUNCH-PLAN.md
RELEASE-CHECKLIST.md

docs/testing/product/
PRODUCT-TEST-PLAN.md
ACCEPTANCE-REPORT.md
SECURITY-TEST-REPORT.md
PERFORMANCE-REPORT.md
ACCESSIBILITY-REPORT.md

docs/project/
PHASE-04-INITIAL-AUDIT.md
PHASE-04-PROGRESS.md
PHASE-04-REPORT.md
PRODUCT-OPEN-ISSUES.md
PRODUCT-RISK-REGISTER.md
NEXT-STEPS.md

Do not produce empty documents.

All documentation must reflect the actual implementation.

PART 25 — DEVELOPMENT SUBPHASES
Execute in this order.

SUBPHASE 04.0 — Product decision and readiness audit.

SUBPHASE 04.1 — Market research and product requirements.

SUBPHASE 04.2 — Product UX and design system.

SUBPHASE 04.3 — Product architecture and data model.

SUBPHASE 04.4 — Frontend foundation.

SUBPHASE 04.5 — Backend functionality.

SUBPHASE 04.6 — ONE CORE integration.

SUBPHASE 04.7 — ONE AI integration where applicable.

SUBPHASE 04.8 — Main product workflows.

SUBPHASE 04.9 — Subscription and usage integration.

SUBPHASE 04.10 — Administration and analytics.

SUBPHASE 04.11 — Security and privacy testing.

SUBPHASE 04.12 — Quality assurance and performance.

SUBPHASE 04.13 — Private beta preparation.

SUBPHASE 04.14 — Commercial strategy and launch documentation.

SUBPHASE 04.15 — Final product assessment.

Do not attempt to deliver the entire product in one huge implementation.

Work in increments.

After every subphase:
1. Test the result.
2. Review code quality.
3. Verify permissions.
4. Update documentation.
5. Record unfinished work.
6. Identify blockers.
7. Confirm acceptance criteria.

PART 26 — FINAL REPORT
Create:

docs/project/PHASE-04-REPORT.md

Include:
1. Selected product.
2. Problem solved.
3. Target market.
4. User personas.
5. Implemented functionality.
6. Incomplete functionality.
7. Architecture.
8. ONE CORE integrations.
9. ONE AI integrations.
10. User experience.
11. Database.
12. Security.
13. Privacy.
14. Testing.
15. Performance.
16. Operating costs.
17. Pricing hypothesis.
18. Product analytics.
19. Beta readiness.
20. Remaining work.
Use explicit implementation statuses:
- COMPLETED AND VERIFIED.
- IMPLEMENTED, TESTS INCOMPLETE.
- PARTIALLY IMPLEMENTED.
- BLOCKED.
- NOT STARTED.
Provide evidence for important completion claims.

Do not report hypothetical customer numbers or revenue as actual results.

PART 27 — NEXT PHASE
Recommend:

PHASE 05 — CLOUD & INFRASTRUCTURE + SECURITY & TRUST.

Explain:
- Which infrastructure improvements are required.
- Which services should be developed internally.
- Which services should remain externally hosted.
- Which security controls require further development.
- How the existing product depends on these systems.
- What must be ready before larger-scale expansion.
Do not automatically start Phase 05.

Wait for explicit founder authorization.

FINAL EXECUTION INSTRUCTION
Build the first commercial product of ONE ECOSYSTEM.

Start with the product recommendation from the approved corporate blueprint.

Use ONE CORE and ONE AI wherever relevant.

Develop real functionality.

Do not fabricate customer demand.

Do not use fake analytics in production.

Do not implement unnecessary features.

Do not process real payments without the required authorization.

Do not launch publicly without an explicit release approval.

Create a product that solves a real problem, has a clear value proposition and can be improved through real feedback.

Inspect the repository.

Execute the subphases sequentially.

Test all important functionality.

Prepare the private beta.

Finish with the complete PHASE 04 report.

DO NOT BEGIN PHASE 05 WITHOUT EXPLICIT AUTHORIZATION.




¿Qué tendremos después de estos dos prompts?
Resultado de las fases 03 y 04


ONE AI

Plataforma de IA con modelos conectados, memoria, recuperación, agentes, herramientas, orquestación y evaluación.
FASE 03




FIRST COMMERCIAL PRODUCT

Primera aplicación comercial utilizando la tecnología compartida de ONE ECOSYSTEM.
FASE 04



La secuencia que debemos respetar
00 → 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08 → 09 → 10

Una precisión importante: construir todas estas fases no garantiza que tendremos una empresa mundial automáticamente. El éxito dependerá también de que consigamos desarrollar tecnología fiable, validar productos con usuarios, controlar costes y encontrar clientes reales.

Mi recomendación es que guardes cada prompt en el repositorio y no permitas que Claude Code empiece una fase nueva hasta que haya entregado el informe y superado sus pruebas de aceptación. Así ONE ECOSYSTEM crecerá sobre tecnología comprobada y no sobre cientos de módulos incompletos.
