## Goal
Connect application configuration, authorization, and operational visibility in one service.

## Study guide
Dependency injection makes collaborators explicit. Separate controller, business, and persistence responsibilities. Profiles select environment-specific configuration; credentials belong in runtime secret configuration.

Authentication establishes identity; authorization decides whether that identity may perform an operation. For token-based APIs, token verification and endpoint access rules both matter. Test denied access as carefully as successful access.

Messaging introduces retries and duplicate delivery into business workflows. Design consumers to tolerate reprocessing and make failure handling observable. Service health, request latency, errors, and dependency failures help explain behavior after deployment. Keep operational endpoints appropriately protected.

## Practice
Build a task API with a service layer, persistence, and owner-based access. Add separate development and test configuration, health reporting, and a message-consumer design for task notifications.

## Self-review
Verify anonymous rejection, cross-user access denial, invalid input handling, and dependency failure behavior. Explain how a duplicate notification event avoids causing the business action twice.