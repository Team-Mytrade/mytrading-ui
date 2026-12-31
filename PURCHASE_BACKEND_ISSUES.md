# Purchase module: backend issues

Found on 29 December 2026 by reading the front end's workarounds and by testing against the live API.
Items marked "seen live" showed up in that test; confirm the others against the service before fixing them.

| # | Area | Issue | Suggested fix |
| --- | --- | --- | --- |
| 1 | Goods receipts | The list has no quantity still to be replaced, so every accepted row fetches its purchase order and that order's receipts: two extra requests per row. Seen live: 16 extra requests to open the list. | Return `pendingReplacementQuantity` on each receipt in `GET /purchase/grns`. |
| 2 | Requisitions | The reject or cancel reason is appended to `notes` ("… Rejected: no budget"). The page splits the text again, which breaks if a requester writes the same words. | Add `rejectionReason` and `cancellationReason`; leave `notes` unchanged. |
| 3 | Purchase orders | The requisition is `requisitionId` when read but `requisition: { id }` when saved. | Accept and return the same field. |
| 4 | Purchase orders | Lines can come without the product's name, code or batch / expiry / serial settings, so the receipt form needs the product catalogue too. | Return these on each order line. |
| 5 | Products | `GET /common/products/{id}` leaves out `shortName`, `description` and `taxCode`, while `POST /common/products/batch` returns them. Edit calls both and merges them. | Return the full product from the GET. |
| 6 | Categories | A main category has `parentId: 0`. | Return `null`. |
| 7 | Requisitions | Seen live: `GET /purchase/requisition-note` returns 404, so the "type or paste items" box never appears. | Deploy the endpoint. |
| 8 | Requisitions | Seen live: a requisition raised for someone else shows Approve and Reject to the person who raised it, and the server then answers "You cannot approve or reject your own requisition". The response has no field saying who raised it, so the page can't hide the buttons. | Return `createdBy` (or `canApprove`) on each requisition. |
| 9 | Purchase orders | Seen live: an order closed short shows as `RECEIVED`, the same as one received in full (1 of 2 was accepted). | Use a separate status, such as `CLOSED_SHORT`. |
| 10 | Quotations | Seen live: a request stays "Waiting for quotes" after every vendor has quoted. | Move it to a "quoted" status. |
| 11 | Purchase orders | Seen live: `PUT /purchase/approval-status/{id}/APPROVED` approves an order with no delivery date, payment terms or shipping address (PO-2026-00024, made from an RFQ). The page now refuses it, but a direct call still passes. | Return 400 naming the missing fields. |
| 12 | Requisitions | Seen live: a requisition was created and submitted with `userId: 999999`, which should not be an employee (PR-2026-00021). | Check that the employee exists and is active. |
| 13 | Goods receipts | Seen live: a receipt with 1 of 6 rejected is `ACCEPTED`. The page works out "Partly Accepted" from the quantities. | Use a separate status. |
| 14 | Approval limits | Seen live: a second-approval limit (55,000) below the own-approval limit (75,000) was saved, so the own-approval limit never applies. The page now warns. | Refuse it, once the rule is confirmed. |

## Rules to confirm on the server

The page now checks these, but a direct API call would skip the page:

- An order can't ask for more than its requisition, and its totals are rounded to the currency's decimals.
- Accepted plus rejected equals received, and accepted is not above what is still to be received.
- An RFQ's reply-by date is not before its own date, and quoted prices are above zero.
- A rate contract's last day is not before its first day, and quantities ordered on it are not negative.
- Submitting or cancelling a requisition needs `PURCHASE:CREATE`; editing and deleting need `UPDATE` and `DELETE`.
- Deleting the same record twice, or sending the same create twice, has no second effect.
