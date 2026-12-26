=== Corporate Book - PDF Corporate Book, 3D Corporate Book, PDF embed, PDF viewer ===
Contributors: aditya
Tags: corporate book, 3d book, pdf viewer, pdf embed, pdf
Requires at least: 4.6
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 1.4.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Turn any PDF into a realistic 3D Corporate Book, 2D Corporate Book, PDF viewer, PDF embed or PDF slider.

== Description ==

Corporate Book creates a PDF Corporate Book, 3D Corporate Book, PDF viewer and PDF embed for WordPress sites. Provide the PDF link, and Corporate Book transforms your PDF into an immersive 3D Corporate Book.

**Engage with Dynamic 3D Corporate Books!** Transform your flat PDFs into captivating and immersive 3D Corporate Books. Say goodbye to static documents and bring your PDFs to life!

### Viewer Modes available in Corporate Book
- **3D Corporate Book** - Your PDFs and images become interactive, lifelike books, powered by WebGL.
- **2D Corporate Book** - A classic flippable book built with CSS and HTML5. Faster on low-end devices.
- **PDF embed and PDF Viewer** - A vertical reader that looks like a browser's embedded PDF viewer. Good for documents with irregular layouts.
- **PDF Slider** - Shows PDF pages as slides.

### File Formats Supported by Corporate Book
- **PDF / PDF Corporate Book** - Built on PDF.js. All it takes is a link to the PDF file.
- **Image / Image Corporate Book** - Turn a collection of images into a flippable album or portfolio.

### How easy is Corporate Book? Just 5 Steps!

1. Install the Corporate Book plugin.
2. Create a new Corporate Book post.
3. Provide a link to your PDF file and save the post.
4. Copy the generated shortcode, for example `[corporate_book id="123"][/corporate_book]`, and paste it into a page or post.
5. Publish the page or post, and your interactive 3D Corporate Book is ready to flip!

### Corporate Book Feature List
* **Realistic 3D Corporate Book** powered by WebGL.
* **Reliable 2D Corporate Book** for low-end devices.
* WordPress post structure for creating books, and a shortcode to display them.
* Supports both **PDF and image formats**.
* Embedded inline Corporate Book as the default display.
* Popup (lightbox) display with `type="thumb"`, ideal for many books on one page.
* Table of contents for PDF documents, plus a custom table of contents creator.
* **Slider Mode** shows PDF pages as slides.
* Page thumbnails preview.
* **Deep linking** to specific pages via the share button.
* Categories for organizing Corporate Books, and a shortcode to show a whole category.
* **RTL mode** for right-to-left languages.
* Supports more than 1000 pages and files over 500MB.
* Partial loading (on-demand pages): large files start with a small amount of data.

### TOP FEATURES
All of these are set for every book at once in **Corporate Book > Global Settings**.

* **Global Settings** - Control display mode, size, background, flip duration, page mode, sound and autoplay for all Corporate Books at once.
* **PDF Links** - Links inside your PDFs are clickable.
* **PDF Links Target** - Open PDF links in the same tab or a new tab.
* **Controls Customization** - Choose which controls to show or hide.
* **Search Control** - Add a search button to the toolbar.
* **Paper Flexibility** - Set how stiff the 3D pages are.
* **Text Translation** - Translate the text of the controls and buttons, or use your translation plugin.
* **Google Analytics** - Track when readers open Corporate Books.
* **Stage Padding** - Set the padding between the 3D Corporate Book and its container.
* **Zoom on Mouse Scroll** - Turn mouse-wheel zoom on or off.
* **Zoom Ratio** - Choose how much each zoom step zooms.
* **Share Prefix** - Change the share-link prefix. The default is `corporate-book-`.
* **PDF Attachment Page** - PDF media attachment pages show the PDF as a Corporate Book.
* **PDF Partial Loading Size** - Tune how much of the PDF each request loads.
* **Spiral 3D Corporate Book** - Show a spiral binding on 3D books.
* **3D Hybrid Corporate Book** - 3D on computers and the lighter 2D book on phones, chosen automatically.
* **Calendar Mode** - 3D books bound at the top that flip upward, like a wall calendar.
* **3D Tilt and Rotation** - Lean the 3D book back or to the side, and rotate PDF pages.
* **Book Shelf** - `[corporate_book books="all" shelf="true"]` shows your books on a shelf.
* **Trigger Lightbox and Link Lightbox** - Open a book in a popup from a button, a text link or your own HTML: `type="button"`, `type="link"` or `type="custom"`.
* **Corporate Book Post URLs** - Give every book its own page at `/business-magazine/book-name/`.
* **Auto Generate Thumb** - The book editor makes the thumbnail from the first page of the PDF.

### Print copies (offline)
Readers can buy printed books as well as the digital subscription.

**Set up**

1. **Global Settings > Shipping & Selling:** keep **Sell Print Copies** on; enter your **Product Cost per Copy** and **Packaging Cost per Order** (used only for profit figures), the **Weight of One Copy** and **Box or Mailer Weight**, how readers pay for shipping (**by zone**, a **flat** average per 500 g, or **free**), and check the **Courier Rates from Noida** table (Delhi NCR, metro cities, rest of India, remote areas: first 500 g, each extra 500 g, delivery days). The **Profit per order** calculator under the table shows price minus copy, box and courier for any price, number of copies and zone. Optionally set **Free Shipping Above**, **Cash on Delivery**, **Terms of Use Page** and **Order Email**.
2. **Each book > Book tab > Print copy:** turn on **Sell Print Copy**, enter the **Print Price** and **Copies in Stock** (empty = print on demand), and optionally the book's own **Weight** and **Product Cost**.
3. Razorpay keys from the Subscription tab are used for print orders too.

**How readers buy**

* The "preview has ended" panel shows **Buy print copy**; the Subscription page lists every book for sale under **Print copies**; a floating **Cart (n)** link follows them around the site.
* The **Cart** page (created automatically, `[corporate_book_cart]`) has quantities (1-10, within stock), the delivery address (name, 10-digit mobile, email, house and building, street, landmark, city, state, 6-digit PIN), a live shipping quote and payment by Razorpay or cash on delivery. Guests sign in or sign up first; their cart is kept.
* Shipping is the courier rate for the zone of the delivery PIN code (Delhi NCR, metro city, rest of India, or North-East / J&K / Ladakh / islands / army post) for the parcel's weight: every copy plus the box, charged per 500 g slab. The cart shows it in a **Price Details** box with any coupon, the total, what the reader saves and the delivery time, and links your Terms of Use and Privacy Policy.
* **My account** shows **My print orders** (status, courier and tracking) and the saved **Delivery address**.

**How you fulfil orders**

* **Corporate Books > Print Orders** lists orders with customer, books, total, payment and status. Open an order to see the address and phone, and set the status (Paid / Cash on delivery, Shipped, Delivered, Cancelled, Refunded), courier, tracking number and link.
* Customers are emailed when an order is placed, shipped (with tracking), delivered, cancelled or refunded; you get an email for each new order.
* Stock goes down when an order is paid or placed with cash on delivery, and back up when it is cancelled or refunded. Unpaid online orders are removed after two days.
* With the Razorpay webhook set up, a payment counts even if the reader closes the page, and a refund in Razorpay marks the order Refunded.
* Printed books are GST-exempt in India (HSN 4901), so no tax lines are added; prices are final.

### More for readers
* **Coupons:** Global Settings > Shipping & Selling > Coupon Codes, one per line (`WELCOME10 | 10%`, `FLAT100 | 100`, optionally `| 2026-12-31` as the last day).
* **Delivery estimate:** the Delivery days column of the courier-rate table shows "Delivery in about 1-2 days" in the cart.
* **Free for the first days:** Global Settings > Subscription > **New Magazines Are Free For (days)**: with 7, every new magazine is free for everyone for its first 7 days (the publish day is day 1, in your site's time zone) and then locks by itself. A book can have its own rule in its Book tab, **Who Can Read It**: free for the first days, free until a date, subscribers only, or always free. **Everyone Reads Free Until** opens every book for a promotion. Covers show a Free tag and the last free day meanwhile.
* **Page links:** anyone can click **Copy link to this page** in the reader (or add `?cb_from=20` to the book's address). The link opens the magazine at that page; a reader opening the book for the first time gets the free preview starting there, and readers who already used their free pages keep them.
* **More free pages with an account:** Global Settings > Subscription > **Free Preview After Sign In (%)** gives signed-in readers without a subscription a longer preview, a reason to create a free account.
* **Gifts:** tick "This is a gift" at checkout to add a message (printed on the packing slip, no prices). On the Subscription page, "Buy it as a gift" sends the days to another email; an account is made for them if needed.
* **Cancel:** readers cancel orders that have not shipped from My account; online payments are refunded through Razorpay automatically (you are emailed if the refund fails).
* **Returns:** for **Return Window (days)** after delivery (Global Settings > Print, default 7, 0 turns it off) readers see **Return** on the order in My account and give a reason. The order becomes **Return requested** and you get an email. Open the order: set **Returned** to approve (online payments are refunded through Razorpay, copies go back in stock, the reader is emailed; for cash on delivery you are asked to refund by hand) or set **Delivered** again to reject (the reader is emailed).
* **Invoice:** each paid order has an invoice page (Print / Save as PDF) with a running number, your business name, address and GSTIN.
* **Saved books** ("Save for later") on My account, and **Email me when back in stock** on sold-out books.
* **Continue reading** from the last page and **bookmarks** in the reader, kept in the reader's browser; "Continue reading" on My account opens the magazine at the page reached.
* **Online reading with print:** Global Settings > Shipping & Selling > Online Reading With Print gives free days with each print order.

### More for you
* **Who can read it now:** the book list and the book editor say in words what readers get at this moment, for example "Free for everyone until 31 December. It locks by itself on 1 January", and warn when the free pages cannot be made from a PDF.
* **View as guest:** in the toolbar at the top of the site. You always read every book in full; this shows the site as a new reader sees it, with a button to switch back.
* **Corporate Books > Sales:** print and subscription sales for 12 months, best sellers, active subscribers, readers, and anonymous reading statistics per book (opened, average pages read, how many reached the end of the free preview).
* **Export CSV** on Print Orders; **Packing slip** and **Invoice** buttons on each order.
* **Shiprocket:** add an API user's email and password in Global Settings > Shipping & Selling and the pickup location name; each order gets **Send to Shiprocket**, and the tracking number is filled in when Shiprocket returns one.
* **Low stock alert** email at the number you choose; **Make them all now** on the book list creates every missing preview and thumbnail.

### Realistic book and reading desk
* **Realistic Book** (Global Settings > General): a hard cover with rounded boards, visible page edges, pages that bow into the spine, and soft light and shadows. The closed book lies turned a little and follows the mouse. 3D mode only; readers who ask for reduced motion get a calm version.
* **Turning by hand:** readers can take a page at any corner and pull it over with the mouse or a finger. Let go, it falls with the speed they gave it; a short pull lets it fall back. A click, the arrows and the keyboard work as before.
* **Reading Desk:** books lie on a sunlit oak desk with a cup of coffee, a plant and a pen, on the page and in the pop-up. The things make room for the open book. The wood and the plant are photographed and scanned (Poly Haven, public domain).
* **Covers** in All Magazines, on cards and on a magazine's own page are 3D books that open a little when the mouse comes near. A shelf (`[corporate_book books="all" type="thumb" shelf="true"]`) is made of the same oak, unless you choose your own shelf picture.
* **Spiral 3D Book** has metal wire loops and holes in the pages; **Calendar Mode** uses the same paper, bound at the top.

### Library page
Add `[corporate_book_library]` to a page to show every book as a cover card (cover, title, Read Magazine button), grouped by year, with year buttons and a filter list of years and categories. The same cover card shows in post lists.

### Subscription
Lock Corporate Books behind a subscription. Set it up in **Corporate Book > Global Settings > Subscription**:

1. Install a social login plugin (for example Nextend Social Login) so readers can sign in with Google or LinkedIn, and paste its shortcode in **Social Login Shortcode**.
2. Set **Subscription Lock** to True and paste your **Subscribe Page Link**.
3. In **Subscriber Roles**, list the roles your membership plugin gives paying members, for example `cb_member`. Do not use `subscriber`: WordPress gives it to every new account.
4. Open each book and click **Update** once. The free preview (the first 10% of pages by default) and the thumbnail are made automatically. PDFs of any size work; a PDF saved with security settings (a password, or no printing) has to be exported again without them.

How it works:

* Everyone, signed in or not, sees the thumbnail, cover, title and the free preview. A Preview button sits under each thumbnail.
* Subscribers read every page. Everyone else reads the free preview, then sees a "Your free preview has ended" panel with Subscribe and Sign in buttons.
* The free preview starts where the reader opens the book: a link to page 10 (**Copy link to this page**, or `#cbstart-10` at the end of the page address) gives pages 10 onward for the preview percentage. Every page number, thumbnail and contents entry stays in place, but pages outside the free ones read "Subscribe to read this page". Each reader gets one free preview per book: it is kept in their account, or for 30 days in a cookie (`cb_free`) in a guest's own browser. The full PDF is never sent.
* Saving a locked book moves its full PDF into a protected folder. Only readers with access can load it.
* Each book can have its own rule under **Who Can Read It**. Authors and editors always see the full book; use **View as guest** to see it as a reader.
* Pages with books are never cached (browsers, cache plugins, LiteSpeed and CDNs are told so), and page caches are emptied after an update or a change in Global Settings. If a host keeps an old page anyway, the page notices and loads itself again.
* Image books: the lock limits the pages shown, but the image files stay public in the Media Library. Use a PDF book for paid content.

### Accounts and Razorpay payments
Readers sign in, create an account and sign out inside the book. To sell subscriptions without another plugin:

1. In **Global Settings > Subscription**, paste your **Razorpay Key ID** and **Razorpay Key Secret**. Use Test Mode keys first.
2. Set **Subscription Plans**, one per line: `Name | Price | Days of access`, for example `Monthly | 399 | 30`.
3. Readers pick a plan in the "Your free preview has ended" panel and pay with Razorpay Checkout. Access runs for the plan's days.
4. **Auto-renew:** "Renew automatically" is ticked by default next to the plans. Then Razorpay sets up a UPI AutoPay or card mandate and charges the plan again every period; each charge adds the plan's days. Untick it to pay once. Gifts are always paid once. Turn on **Subscriptions** in your Razorpay account first.
5. **Cancelling:** readers press **Turn off auto-renew** in My account. Nothing more is charged, they keep reading until the paid date, and there is no refund for the current period.

The plugin creates a **Subscription** page for you (`[corporate_book_subscription]`): one card per plan with its price and a Subscribe button, plus sign in, sign up and sign out. Add `[corporate_book_account]` to any page for a box with sign in, plans and sign out. Administrators see each reader's subscription in the Users list and can change the "Subscription active until" date on the reader's profile.

Readers never see WordPress itself. The plugin creates a **My account** page (`[corporate_book_profile]`) where readers edit their name, email, phone and company, change or reset their password, see their subscription and payment history, and subscribe or renew. New readers get the Corporate Book Reader role. Readers get no WordPress toolbar, and opening the dashboard or the WordPress sign-up, lost-password or reset screens takes them to My account. Staff who can write posts keep the normal WordPress screens.

**Razorpay webhook (recommended):** in Razorpay Dashboard > Webhooks, add the URL shown under Global Settings > Subscription > Razorpay Webhook Secret, with the events payment.captured, refund.processed, subscription.charged, subscription.cancelled, subscription.halted and subscription.completed, and paste the same secret in that field. Payments then count even if the reader closes the tab, and refunds take the paid days back. Use **Test Razorpay connection** to check your keys.

Readers get an emailed receipt after each payment and a reminder 3 days before access ends.

**Continue with Google:** paste a Google OAuth Client ID in Global Settings > Subscription > Google Client ID. Readers who use it are signed in, or get a reader account the first time. The sign-in box then loads Google's script from accounts.google.com and the site checks the sign-in with oauth2.googleapis.com. See Google's terms and privacy policy.

Razorpay Checkout loads from checkout.razorpay.com when a reader picks a plan, and the plugin calls api.razorpay.com to create and confirm payments. See Razorpay's terms and privacy policy.

On nginx, add this rule so the protected folder cannot be opened directly (Apache uses the included .htaccess):

`location ^~ /wp-content/uploads/corporate-book-protected/ { deny all; }`

Developers can change who counts as subscribed with the `corporate_book_user_is_subscribed` filter ( `$subscribed`, `$user`, `$book_id` ).

== Installation ==

1. Upload the `3d-corporate-book` folder to `/wp-content/plugins/`, or upload the zip in **Plugins > Add New**.
2. Activate **Corporate Book**.
3. Go to **Corporate Book > Add New**.

== Changelog ==

= 1.4.0 =
* New: the Reading Desk is redesigned: photographed oak in soft daylight, a cup of coffee, a plant and a pen, in their true size beside the magazine. It is calmer, and the things leave completely when the open book needs the room.
* Removed: the desk lamp, its button and the dark mode.
* Changed: arrows, close, bookmark and link button on the desk are round, navy on white, so they can be seen on every page. The last two show a sign instead of their text and no longer cover the corner of the magazine; on an upright phone the arrows lie below it.
* Changed: the shelf in book lists is made of the same oak.
* Changed: on a page the arrows lie on the desk beside the magazine instead of over its edges.
* Fixed: the flat (2D) book had no shadow on the desk.

= 1.3.1 =
* Fixed: with Auto Play on, the book went on turning while a reader held a page. Taking a page now stops Auto Play; its button starts it again.
* Fixed: a page corner lifted by a resting mouse stayed lifted after the page turned by itself or with the keyboard, or after a quick move to the other corner.
* Fixed: All Magazines and the magazine page stuck to the site header in some themes.

= 1.3.0 =
* New: a more realistic 3D book: rounded cover boards, real page edges, pages that bow into the spine, soft light, and shadows that move with the page.
* New: readers can pull a page over by hand, with the mouse or a finger, from any corner.
* New: the Reading Desk also fills the pop-up, with new lamp, coffee, pen, glasses and plant on walnut; the lamp can be switched off.
* New: covers in All Magazines, on cards and on a magazine's page are 3D books that open a little under the mouse.
* New: metal wire binding for Spiral 3D Book, the same paper for Calendar Mode, and a walnut shelf.
* Improved: one 3D picture is drawn with fewer steps than before, and flat pages keep the magazine's own colours.
* Fixed: a click with a slightly moving hand now turns the page.
* Fixed: in right-to-left books the bookmark buttons covered the close button of the pop-up.

= 1.2.1 =
* Fixed: the hard cover of a realistic book could not be told from white pages after a few turns; it now has its own colour on every page.
* Fixed: after a jump to another page while the book was opening, the hard cover stayed standing in mid-air.
* Fixed: Curl Amount 5 is almost flat now, as its text says, and amounts from 10 to 60 no longer all look the same.

= 1.2.0 =
* New: magazines free for the first days after publishing, for every book or per book; they lock by themselves.
* New: "Who can read it now" in the book list and editor, and "View as guest".
* New: a longer free preview after sign in (optional).
* Fixed: books made from large PDFs had no free pages, or could crash the page.
* Fixed: readers on one network (a CDN, an office, mobile data) shared one free preview.
* Fixed: a "last free day" was ignored unless a second setting was changed too.
* Fixed: the Subscribe button on a magazine's own page did nothing for signed-in readers.
* Fixed: the magazine page and the menu did not fit on phones.
* Fixed: page links and "Continue reading" open the magazine at the page; bookmarks work in the pop-up reader.
* Fixed: scheduled, pending and deleted books showed through shortcodes.
* Fixed: two books made from one PDF: protecting one took the pages away from the other.
* Fixed: scripts in a book's custom HTML stopped working with block themes.
* Fixed: books set to always free had no Free tag.
* Fixed: old copies of pages stayed in LiteSpeed and CDN caches after an update or after switching the plugin on.
* Fixed: after a book was locked, a CDN could go on sending the copy of the PDF it had kept.
* Fixed: a payment confirmed twice at the same moment counted twice; auto-renew stopped adding days after about 20 payments; a partial refund ended access.
* Fixed: orders that a coupon makes free could not be placed; coupon and subscription days now follow the site's time zone.
* Fixed: forms on a page kept by a cache, or in an old tab, failed with "Something went wrong".

= 1.0.0 =
* First release of Corporate Book.
* Subscription lock: sign-in gate, free preview, Subscribe link and protected PDFs.
