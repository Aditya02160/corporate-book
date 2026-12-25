<?php
/**
 * Protected full PDFs for books behind the subscription lock.
 *
 * Saving a locked book moves its PDF into uploads/corporate-book-protected/ under a random
 * name. Readers load it through ?corporate_book_pdf=<book id>, which streams the file (with
 * HTTP Range support for partial loading) only after Corporate_Book::user_has_access().
 *
 * @package corporate book
 */

if ( ! defined( 'ABSPATH' ) ) {
  exit;
}

class Corporate_Book_Protected_PDF {

  const DIR   = 'corporate-book-protected';
  const QUERY = 'corporate_book_pdf';

  /**
   * The running instance, used by protect_all().
   *
   * @var Corporate_Book_Protected_PDF
   */
  public static $instance;

  public function __construct() {
    self::$instance = $this;
    add_action( 'init', array( $this, 'serve' ), 20 );
    // After save_meta_boxes() (save_post, priority 10) has stored the book settings.
    add_action( 'save_post', function ( $post_id ) {
      // A CDN may keep its copy of a public PDF for a year: once the file is moved, the old address must stop working there too.
      if ( $this->protect( $post_id ) ) {
        Corporate_Book::purge_caches();
      }
    }, 20 );
  }

  /**
   * Link that streams a book's full PDF to readers with access.
   *
   * @param int $book_id Book post ID.
   *
   * @return string
   */
  public static function url( $book_id ) {
    return add_query_arg( self::QUERY, (int) $book_id, home_url( '/' ) );
  }

  /**
   * Whether a URL points into the protected folder.
   *
   * @param string $url File URL.
   *
   * @return bool
   */
  public static function in_protected_dir( $url ) {
    return 0 === strpos( set_url_scheme( (string) $url ), set_url_scheme( wp_get_upload_dir()['baseurl'] ) . '/' . self::DIR . '/' );
  }

  /**
   * Whether a book's PDF already lives in the protected folder.
   *
   * @param int $book_id Book post ID.
   *
   * @return bool
   */
  public static function is_protected( $book_id ) {
    $data = get_post_meta( $book_id, '_corporate_book_data', true );
    return is_array( $data ) && ! empty( $data['pdf_source'] ) && self::in_protected_dir( $data['pdf_source'] );
  }

  /**
   * Protects the PDFs of all locked books, e.g. right after the lock is turned on.
   */
  public static function protect_all() {
    $ids = get_posts( array( 'post_type' => 'corporate_book', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids' ) );
    foreach ( $ids as $id ) {
      self::$instance->protect( $id );
    }
  }

  /**
   * Local path of a book's PDF inside the uploads folder, or '' for external or missing files.
   *
   * @param int $book_id Book post ID.
   *
   * @return string
   */
  public static function local_path( $book_id ) {
    $data    = get_post_meta( $book_id, '_corporate_book_data', true );
    $url     = is_array( $data ) && ! empty( $data['pdf_source'] ) ? set_url_scheme( $data['pdf_source'] ) : '';
    $uploads = wp_get_upload_dir();
    $baseurl = set_url_scheme( $uploads['baseurl'] ) . '/';
    if ( '' === $url || 0 !== strpos( $url, $baseurl ) ) {
      return '';
    }
    $relative = rawurldecode( strtok( substr( $url, strlen( $baseurl ) ), '?#' ) );
    $path     = realpath( $uploads['basedir'] . '/' . $relative );
    $root     = realpath( $uploads['basedir'] );
    // Only PDF files inside the uploads folder.
    if ( ! $path || ! $root || 0 !== strpos( $path, $root . DIRECTORY_SEPARATOR ) || ! is_file( $path )
         || 'pdf' !== strtolower( pathinfo( $path, PATHINFO_EXTENSION ) ) ) {
      return '';
    }
    return $path;
  }

  /**
   * Streams the full PDF of ?corporate_book_pdf=<id> to readers with access; 403 for everyone else.
   */
  public function serve() {
    // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only download; access is checked below.
    if ( ! isset( $_GET[ self::QUERY ] ) ) {
      return;
    }
    $book_id = absint( wp_unslash( $_GET[ self::QUERY ] ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
    $book    = get_post( $book_id );
    $base    = Corporate_Book::get_instance();
    Corporate_Book::no_cache();
    // "Books you've read": counted here too, so it works without the page scripts (caching or script-optimizer plugins).
    if ( $book && 'corporate_book' === $book->post_type && get_current_user_id() && class_exists( 'Corporate_Book_Reader' ) ) {
      Corporate_Book_Reader::seen( get_current_user_id(), $book_id );
    }
    if ( ! $book || 'corporate_book' !== $book->post_type
         || ( 'publish' !== $book->post_status && ! current_user_can( 'read_post', $book_id ) )
         || ! $base->user_has_access( $book_id ) ) {
      // Readers without access may get the preview copy: every page, but only N pages from ?start= are real.
      $path  = self::local_path( $book_id );
      $total = $book && 'corporate_book' === $book->post_type && 'publish' === $book->post_status && isset( $_GET['start'] ) && '' !== $path ? Corporate_Book_Window::count_pages( $path ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
      if ( $total > 0 ) {
        $start = min( $total, max( 1, absint( $_GET['start'] ) ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
        // One free window per reader and book: later requests get the first window again.
        $start = min( $total, Corporate_Book_Window::reader_start( $book_id, $start, true ) );
        $note  = __( 'Subscribe to read this page', '3d-corporate-book' );
        // The placeholder text is drawn with a built-in PDF font, which only has Latin letters.
        $note  = preg_match( '/^[\x20-\x7E]+$/', $note ) ? $note : 'Subscribe to read this page';
        $file  = Corporate_Book_Window::file( $path, $start, $base->preview_pages( $total ), $note );
        if ( '' !== $file ) {
          $this->stream( $file );
          exit;
        }
      }
      status_header( 403 );
      exit;
    }
    $path = self::local_path( $book_id );
    if ( '' === $path ) {
      status_header( 404 );
      exit;
    }
    $this->stream( $path );
    exit;
  }

  /**
   * Sends a file, honouring a single "Range: bytes=start-end" request header.
   *
   * @param string $path File path.
   */
  private function stream( $path ) {
    $size  = filesize( $path );
    $start = 0;
    $end   = $size - 1;
    $range = isset( $_SERVER['HTTP_RANGE'] ) ? sanitize_text_field( wp_unslash( $_SERVER['HTTP_RANGE'] ) ) : '';
    while ( ob_get_level() ) {
      ob_end_clean();
    }
    if ( preg_match( '/^bytes=(\d*)-(\d*)$/', $range, $m ) && ( '' !== $m[1] || '' !== $m[2] ) ) {
      if ( '' === $m[1] ) {
        $start = max( 0, $size - (int) $m[2] );
      } else {
        $start = (int) $m[1];
        $end   = '' === $m[2] ? $end : min( $end, (int) $m[2] );
      }
      if ( $start > $end ) {
        status_header( 416 );
        header( 'Content-Range: bytes */' . $size );
        return;
      }
      status_header( 206 );
      header( 'Content-Range: bytes ' . $start . '-' . $end . '/' . $size );
    } else {
      status_header( 200 );
    }
    header( 'Content-Type: application/pdf' );
    header( 'Content-Disposition: inline' );
    header( 'X-Content-Type-Options: nosniff' );
    header( 'Accept-Ranges: bytes' );
    header( 'Content-Length: ' . ( $end - $start + 1 ) );
    $file = fopen( $path, 'rb' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fopen
    fseek( $file, $start );
    for ( $left = $end - $start + 1; $left > 0 && ! feof( $file ); ) {
      $chunk = fread( $file, min( 65536, $left ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fread
      echo $chunk; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- binary PDF bytes.
      $left -= strlen( $chunk );
      flush(); // send as it is read: a server that collects the whole answer first can run out of memory
    }
    fclose( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose
  }

  /**
   * Moves a locked book's PDF out of the public uploads into the protected folder.
   *
   * @param int $post_id Saved post ID.
   *
   * @return bool Whether the file was moved now.
   */
  public function protect( $post_id ) {
    if ( wp_is_post_revision( $post_id ) || 'corporate_book' !== get_post_type( $post_id )
         || ! Corporate_Book::get_instance()->book_is_locked( $post_id, true ) ) { // free days end, so protect the file anyway
      return false;
    }
    $path    = self::local_path( $post_id );
    $uploads = wp_get_upload_dir();
    $dir     = $uploads['basedir'] . '/' . self::DIR;
    if ( '' === $path || ! $this->prepare_dir( $dir ) || 0 === strpos( $path, realpath( $dir ) . DIRECTORY_SEPARATOR ) ) {
      return false;
    }
    $data       = get_post_meta( $post_id, '_corporate_book_data', true );
    $attachment = attachment_url_to_postid( $data['pdf_source'] );
    // Only move files the saving user may manage: their own attachments, or any file for admins.
    if ( $attachment ? ! current_user_can( 'edit_post', $attachment ) : ! current_user_can( 'manage_options' ) ) {
      return false;
    }
    // A random prefix keeps the file unguessable on servers that ignore .htaccess (nginx).
    $name   = wp_generate_password( 20, false ) . '-' . sanitize_file_name( basename( $path ) );
    $target = $dir . '/' . $name;
    if ( ! rename( $path, $target ) ) { // phpcs:ignore WordPress.WP.AlternativeFunctions.rename_rename
      return false;
    }
    if ( $attachment ) {
      update_attached_file( $attachment, $target );
      // Private attachments are hidden from the public media REST API and attachment pages.
      wp_update_post( array( 'ID' => $attachment, 'post_status' => 'private' ) );
    }
    $old                = $data['pdf_source'];
    $data['pdf_source'] = $uploads['baseurl'] . '/' . self::DIR . '/' . $name;
    update_post_meta( $post_id, '_corporate_book_data', $data );
    // Other published books made from the same file would point at nothing now.
    foreach ( self::published( $post_id ) as $other => $their ) {
      if ( set_url_scheme( $their['pdf_source'] ) === set_url_scheme( $old ) ) {
        update_post_meta( $other, '_corporate_book_data', array( 'pdf_source' => $data['pdf_source'] ) + $their );
      }
    }
    return true;
  }

  /** Data of the published books that have a PDF: book ID => data. */
  private static function published( $except = 0 ) {
    $books = array();
    foreach ( get_posts( array( 'post_type' => 'corporate_book', 'post_status' => 'publish', 'numberposts' => -1, 'fields' => 'ids', 'exclude' => array( $except ) ) ) as $id ) {
      $data = get_post_meta( $id, '_corporate_book_data', true );
      if ( is_array( $data ) && ! empty( $data['pdf_source'] ) ) {
        $books[ $id ] = $data;
      }
    }
    return $books;
  }

  /** Whether a book's PDF should be in this site's uploads folder but is not there. */
  public static function is_missing( $book_id ) {
    $data = get_post_meta( $book_id, '_corporate_book_data', true );
    return is_array( $data ) && ! empty( $data['pdf_source'] ) && '' === self::local_path( $book_id )
      && 0 === strpos( set_url_scheme( $data['pdf_source'] ), set_url_scheme( wp_get_upload_dir()['baseurl'] ) . '/' );
  }

  /**
   * Once, after the update to 1.2.0: finds the PDFs of published books that lost theirs when another book made from
   * the same file was protected.
   */
  public static function find_moved() {
    $uploads = wp_get_upload_dir();
    foreach ( self::published() as $id => $data ) {
      // Protected files are called <20 random letters>-<original name>.
      $found = self::is_missing( $id ) ? glob( $uploads['basedir'] . '/' . self::DIR . '/' . str_repeat( '?', 20 ) . '-' . sanitize_file_name( basename( rawurldecode( $data['pdf_source'] ) ) ) ) : array();
      if ( $found && 1 === count( $found ) ) {
        update_post_meta( $id, '_corporate_book_data', array( 'pdf_source' => $uploads['baseurl'] . '/' . self::DIR . '/' . basename( $found[0] ) ) + $data );
      }
    }
  }

  /**
   * Creates the protected folder with deny rules for Apache.
   *
   * @param string $dir Folder path.
   *
   * @return bool Whether the folder exists.
   */
  private function prepare_dir( $dir ) {
    if ( ! wp_mkdir_p( $dir ) ) {
      return false;
    }
    if ( ! file_exists( $dir . '/.htaccess' ) ) {
      // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
      file_put_contents( $dir . '/.htaccess', "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n" );
    }
    if ( ! file_exists( $dir . '/index.php' ) ) {
      file_put_contents( $dir . '/index.php', "<?php\n// Silence is golden.\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
    }
    return true;
  }
}

new Corporate_Book_Protected_PDF();
