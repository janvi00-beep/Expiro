# DueWise Firestore Security Specification

## 1. Data Invariants
1. Every document in `users/{userId}` belongs strictly to `request.auth.uid == userId` with verified email (`request.auth.token.email_verified == true`), and `users` collection listing is completely forbidden.
2. Every document in `products/{productId}` must specify `userId == request.auth.uid` on creation and preserve `userId` and `createdAt` immutably on update.
3. Every document in `userFiles/{fileId}` must specify `userId == request.auth.uid`, enforce strict size limits (`<= 900000` bytes) to prevent resource exhaustion, and block unauthorized reads/lists.
4. All document IDs (`userId`, `productId`, `fileId`) must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.
5. All timestamps (`createdAt`, `updatedAt`) must equal `request.time`.

## 2. The "Dirty Dozen" Malicious Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Product Read**: `GET /products/prod-1` with `auth == null`.
2. **Cross-User Product Read**: `GET /products/prod-alice` as `bob` where `resource.data.userId == "alice"`.
3. **Unscoped Product List Query**: `LIST /products` without `where("userId", "==", request.auth.uid)`.
4. **Identity Spoofing on Product Create**: `CREATE /products/p1` as `bob` with `userId: "alice"`.
5. **Unverified Email Write**: `CREATE /products/p2` as `bob` with `token.email_verified: false`.
6. **Shadow Ghost Field Injection**: `CREATE /products/p3` with extra field `isAdmin: true`.
7. **ID Poisoning**: `CREATE /products/../../etc/passwd` or 500-char document ID.
8. **Immutable Field Tampering**: `UPDATE /products/p1` changing `userId` or `createdAt`.
9. **Timestamp Forgery**: `CREATE /products/p4` with client-backdated `createdAt` (`!= request.time`).
10. **Array Bombing**: `UPDATE /products/p1` setting `warrantyDocumentUrls` to 50 elements (`> 10`).
11. **Oversized String Exhaustion**: `UPDATE /products/p1` setting `notes` to 10,000 characters (`> 2000`).
12. **PII Directory Scraping**: `LIST /users` as an authenticated user trying to enumerate user emails.
