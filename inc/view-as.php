<?php
/**
 * "View as guest": editors always read every book in full, so they cannot see the free preview, the lock or the
 * Free tags the way readers do. This shows them the site as a guest for up to an hour, with a bar to switch back.
 *
 * @package corporate book
 */

if ( ! defined( 'ABSPATH' ) ) {
  exit;
}

class Corporate_Book_View_As {

  const COOKIE = 'cb_view_guest';

  public function __construct() {
    if ( ! current_user_can( 'edit_posts' ) ) {
      return;
    }
    if ( isset( $_GET['cb_view'] ) ) {
      add_action( 'init', array( $this, 'change' ), 1 );
      return;
    }
    add_action( 'admin_bar_menu', array( $this, 'menu' ), 90 );
    if ( self::on() ) {
      $exit = self::url( 'me', remove_query_arg( 'cb_fresh' ) );
      // From here on this page is built for a guest: only what readers see changes, never what they may do.
      wp_set_current_user( 0 );
      Corporate_Book::no_cache();
      add_action( 'wp_footer', function () use ( $exit ) {
        echo '<div class="cb-view-as" role="status" style="position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483000;display:flex;gap:14px;align-items:center;max-width:92vw;padding:10px 12px 10px 18px;border-radius:999px;background:#13235c;color:#fff;font:600 14px/1.3 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35)"><span>' . esc_html__( 'You are viewing the site as a guest', '3d-corporate-book' ) . '</span><a href="' . esc_url( $exit ) . '" style="padding:7px 14px;border-radius:999px;background:#fff;color:#13235c;text-decoration:none">' . esc_html__( 'Back to my view', '3d-corporate-book' ) . '</a></div>';
      }, 99 );
    }
  }

  /** Whether this page view is to be shown as a guest sees it: normal site pages and the PDFs they load. */
  private static function on() {
    $path = isset( $_SERVER['REQUEST_URI'] ) ? (string) wp_unslash( $_SERVER['REQUEST_URI'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- only compared.
    // Not the dashboard, sign-in, block editor (REST) or page builder: those need the real user.
    if ( empty( $_COOKIE[ self::COOKIE ] ) || is_admin() || 'index.php' !== $GLOBALS['pagenow'] || is_customize_preview()
         || isset( $_GET['rest_route'] ) || isset( $_GET['preview'] ) || isset( $_GET['elementor-preview'] ) || false !== strpos( $path, '/' . rest_get_url_prefix() . '/' ) ) {
      return false;
    }
    // The book editor reads the full PDF to make the thumbnail and preview.
    return ! isset( $_GET[ Corporate_Book_Protected_PDF::QUERY ] ) || 0 !== strpos( (string) wp_get_raw_referer(), admin_url() ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- only looks at the address.
  }

  /** For background requests of a page shown in the guest view: answer as for a guest too. */
  public static function same_view() {
    if ( ! empty( $_COOKIE[ self::COOKIE ] ) && current_user_can( 'edit_posts' ) ) {
      wp_set_current_user( 0 );
    }
  }

  /**
   * Link that switches the view and then opens a page.
   *
   * @param string $view guest or me.
   * @param string $page Page to open; '' = the page the link is on.
   *
   * @return string
   */
  public static function url( $view, $page = '' ) {
    return wp_nonce_url( add_query_arg( 'cb_view', $view, '' === $page ? home_url( '/' ) : $page ), 'cb_view' );
  }

  public function change() {
    if ( wp_verify_nonce( isset( $_GET['_wpnonce'] ) ? sanitize_key( $_GET['_wpnonce'] ) : '', 'cb_view' ) ) {
      $guest = 'guest' === $_GET['cb_view'];
      $path  = array( 'path' => COOKIEPATH ? COOKIEPATH : '/', 'domain' => COOKIE_DOMAIN ? COOKIE_DOMAIN : '', 'secure' => is_ssl(), 'httponly' => true, 'samesite' => 'Lax' );
      setcookie( self::COOKIE, $guest ? '1' : '', array( 'expires' => $guest ? time() + HOUR_IN_SECONDS : 1 ) + $path );
      // Each look starts like a new reader, without the free pages opened last time.
      setcookie( Corporate_Book_Window::COOKIE, '', array( 'expires' => 1 ) + $path );
    }
    nocache_headers();
    wp_safe_redirect( remove_query_arg( array( 'cb_view', '_wpnonce' ) ) );
    exit;
  }

  public function menu( $bar ) {
    if ( ! is_admin() ) {
      $bar->add_node( array( 'id' => 'cb-view-guest', 'title' => __( 'View as guest', '3d-corporate-book' ), 'href' => self::url( 'guest', remove_query_arg( 'cb_fresh' ) ), 'meta' => array( 'title' => __( 'See the free preview, the lock and the Free tags the way readers do', '3d-corporate-book' ) ) ) );
    }
  }
}

new Corporate_Book_View_As();
