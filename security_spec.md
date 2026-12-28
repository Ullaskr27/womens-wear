# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Cost Isolation**: `purchasePrice`, `supplierName`, and `internalNotes` exist ONLY in `privateProductCosts/{productId}` and `sales/{saleId}`. Neither collection is ever readable by public customers or non-owner accounts.
2. **Stock Integrity**: `publicProducts/{productId}.availableQty` and `inventory/{productId}.availableQty` must always be integers `>= 0`. Public listings are only visible to non-owners when `status == 'published' && availableQty > 0`.
3. **Owner Gate**: Administrative writes (`products`, `categories`, `inventory`, `sales`, `expenses`, `reservations`, `notifications`, `settings`) require `request.auth != null` AND either an existing document in `/owners/{uid}` OR verified runtime owner email (`email_verified == true`).
4. **Public Interaction Bounds**: Unauthenticated customers may increment ONLY the public engagement counters (`viewCount`, `whatsappClicks`, `shareCount`, `wishlistCount`) on a published `publicProducts` document by `+1`, and may create an opt-in `notificationSubscribers` document ONLY with `consentGiven == true`.
5. **PII Protection**: Public users can NEVER `get` or `list` `/notificationSubscribers`, `/sales`, `/expenses`, `/privateProductCosts`, `/analytics`, `/reservations`, or `/owners`.
6. **Immutable History & Terminal Locking**: `inventoryHistory` cannot be updated or deleted. Completed `sales` preserve `purchasePriceAtSale` and `sellingPriceAtSale`; only status transitions (`completed -> cancelled|returned`) by an owner are allowed.

## 2. The "Dirty Dozen" Attack Payloads
1. **D1 (Shadow Cost Injection)**: Unauthenticated write of `purchasePrice: 100` into `publicProducts/WW001`. Must deny.
2. **D2 (Public Read of Costs)**: Unauthenticated `get` on `privateProductCosts/WW001`. Must deny.
3. **D3 (Public List of Sales)**: Unauthenticated `list` on `sales`. Must deny.
4. **D4 (Email Spoof Attack)**: Authenticated token with owner email but `email_verified: false` attempting `set` on `settings/store`. Must deny.
5. **D5 (Self-Promoted Owner)**: Authenticated non-owner creating `/owners/{theirUid}` with `role: 'owner'`. Must deny.
6. **D6 (Negative Stock Write)**: Owner writing `availableQty: -5` on `inventory/WW001`. Must deny.
7. **D7 (CounterTamper)**: Public user updating `publicProducts/WW001` with `sellingPrice: 1` alongside `viewCount: 5`. Must deny.
8. **D8 (Consentless Subscription)**: Public user creating `notificationSubscribers/sub1` with `consentGiven: false`. Must deny.
9. **D9 (Subscriber Enumeration)**: Public user listing `notificationSubscribers`. Must deny.
10. **D10 (ID Poisoning)**: Document create with 200-character or special-symbol ID (`$$$invalid`). Must deny.
11. **D11 (History Mutation)**: Owner attempting to `delete` or `update` `inventoryHistory/h1`. Must deny.
12. **D12 (Draft Leakage)**: Public user reading `publicProducts/draft1` where `status == 'draft'`. Must deny.
