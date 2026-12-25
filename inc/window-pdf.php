<?php
/**
 * Free preview from any page: builds a copy of a book's PDF with every page, where only the reader's
 * window (for example pages 10-14) is real and every other page says "Subscribe to read this page".
 * Page numbers, thumbnails and the table of contents keep matching the real book, and the full PDF is
 * never sent to readers without access.
 *
 * Reads classic and compressed (PDF 1.5+) cross-reference tables and object streams, in small pieces so
 * PDFs of any size work with little memory. Encrypted or damaged PDFs cannot be read; callers then fall
 * back to the "first pages" preview.
 *
 * @package corporate book
 */

if ( ! defined( 'ABSPATH' ) ) {
  exit;
}

class Corporate_Book_Window {

  private $file;                // open source PDF; read piece by piece, because a magazine can be larger than PHP's memory
  private $size     = 0;
  private $offsets  = array(); // object number => byte offset
  private $packed   = array(); // object number => array( object stream number, index )
  private $streams  = array(); // decoded object streams
  private $trailer  = array();

  /**
   * @param resource $file Open PDF file.
   */
  public function __construct( $file ) {
    $this->file = $file;
    fseek( $file, 0, SEEK_END );
    $this->size = (int) ftell( $file );
    $tail       = $this->bytes( max( 0, $this->size - 65536 ), 65536 );
    $start      = strrpos( $tail, 'startxref' );
    if ( false === $start || ! preg_match( '/startxref\s+(\d+)/', $tail, $m, 0, $start ) ) {
      throw new Exception( 'no startxref' );
    }
    $seen = array();
    for ( $at = (int) $m[1]; null !== $at && ! isset( $seen[ $at ] ); ) {
      $seen[ $at ] = true;
      $at          = $this->xref( $at );
    }
    if ( isset( $this->trailer['Encrypt'] ) || empty( $this->trailer['Root'] ) ) {
      throw new Exception( 'encrypted or no root' );
    }
  }

  // ---- Reading -------------------------------------------------------------------------------

  private function bytes( $at, $length ) {
    if ( $at < 0 || $at >= $this->size || $length < 1 ) {
      return '';
    }
    fseek( $this->file, $at );
    return (string) stream_get_contents( $this->file, $length );
  }

  /**
   * Reads one cross-reference section; returns the offset of the previous one, or null.
   */
  private function xref( $at ) {
    $at += strspn( $this->bytes( $at, 64 ), " \t\r\n" );
    if ( 'xref' === $this->bytes( $at, 4 ) ) {
      // The table and the trailer dictionary after it.
      for ( $length = 262144; ; $length *= 4 ) {
        $body = $this->bytes( $at + 4, $length );
        $end  = strpos( $body, 'trailer' );
        if ( ( false !== $end && self::value_end( $body, $end + 7 ) < strlen( $body ) ) || $at + 4 + $length >= $this->size ) {
          break;
        }
      }
      if ( false === $end ) {
        throw new Exception( 'no trailer' );
      }
      // Row by row: one pattern for the whole table gives up on magazines with tens of thousands of objects.
      for ( $p = 0; $p < $end && preg_match( '/\G\s*(\d+)\s+(\d+)\s+/', $body, $s, 0, $p ); ) {
        $p += strlen( $s[0] );
        for ( $i = 0; $i < (int) $s[2] && preg_match( '/\G\s*(\d{10})\s+\d{5}\s+([nf])/', $body, $row, 0, $p ); $i++ ) {
          $p  += strlen( $row[0] );
          $num = (int) $s[1] + $i;
          if ( 'n' === $row[2] && ! isset( $this->offsets[ $num ] ) && ! isset( $this->packed[ $num ] ) ) {
            $this->offsets[ $num ] = (int) $row[1];
          }
        }
      }
      $dict = self::dict( substr( $body, $end + 7 ) );
      $this->trailer += $dict;
      if ( isset( $dict['XRefStm'] ) ) {
        $this->xref( (int) $dict['XRefStm'] );
      }
      return isset( $dict['Prev'] ) ? (int) $dict['Prev'] : null;
    }
    // Cross-reference stream (PDF 1.5+).
    list( $dict, $data ) = $this->parse_object( $at );
    $dict = self::dict( $dict );
    if ( ! $data || ! isset( $dict['W'], $dict['Size'] ) ) {
      throw new Exception( 'no cross-reference table' );
    }
    $this->trailer += $dict;
    $rows  = $this->decode( $dict, $this->bytes( $data[0], $data[1] ) );
    $w     = array_map( 'intval', self::array_items( $dict['W'] ) );
    $index = isset( $dict['Index'] ) ? array_map( 'intval', self::array_items( $dict['Index'] ) ) : array( 0, (int) $dict['Size'] );
    $size  = array_sum( $w );
    $pos   = 0;
    for ( $k = 0; $k + 1 < count( $index ); $k += 2 ) {
      for ( $n = 0; $n < $index[ $k + 1 ]; $n++, $pos += $size ) {
        $f = array();
        $o = $pos;
        foreach ( $w as $width ) {
          $v = 0;
          for ( $b = 0; $b < $width; $b++ ) {
            $v = ( $v << 8 ) | ord( $rows[ $o++ ] ?? "\0" );
          }
          $f[] = $v;
        }
        $type = $w[0] ? $f[0] : 1;
        $num  = $index[ $k ] + $n;
        if ( isset( $this->offsets[ $num ] ) || isset( $this->packed[ $num ] ) ) {
          continue;
        }
        if ( 1 === $type ) {
          $this->offsets[ $num ] = $f[1];
        } elseif ( 2 === $type ) {
          $this->packed[ $num ] = array( $f[1], $f[2] );
        }
      }
    }
    return isset( $dict['Prev'] ) ? (int) $dict['Prev'] : null;
  }

  /**
   * The object at a byte offset: array( dictionary or value text, array( stream offset, stream length ) or null ).
   */
  private function parse_object( $at ) {
    // Most objects fit in 4 KB; a longer one is read again with more bytes.
    for ( $length = 4096; ; $length *= 8 ) {
      $head = $this->bytes( $at, $length );
      if ( ! preg_match( '/\G\s*\d+\s+\d+\s+obj\s*/', $head, $m ) ) {
        throw new Exception( 'bad object at ' . $at );
      }
      $start = strlen( $m[0] );
      $end   = self::value_end( $head, $start );
      if ( $end + 32 < strlen( $head ) || $at + $length >= $this->size ) {
        break;
      }
    }
    $value = substr( $head, $start, $end - $start );
    if ( preg_match( '/\G\s*stream\r?\n/', $head, $s, 0, $end ) ) {
      $dict   = self::dict( $value );
      $length = isset( $dict['Length'] ) ? $dict['Length'] : '0';
      if ( preg_match( '/^(\d+)\s+\d+\s+R$/', $length, $r ) ) {
        $length = trim( $this->get( (int) $r[1] ) );
      }
      return array( $value, array( $at + $end + strlen( $s[0] ), (int) $length ) );
    }
    return array( $value, null );
  }

  /**
   * The object with this number: array( value text, array( stream offset, stream length ) or null ).
   */
  public function raw( $num ) {
    if ( isset( $this->offsets[ $num ] ) ) {
      return $this->parse_object( $this->offsets[ $num ] );
    }
    if ( isset( $this->packed[ $num ] ) ) {
      list( $stream, $index ) = $this->packed[ $num ];
      if ( ! isset( $this->streams[ $stream ] ) ) {
        list( $dict, $data ) = $this->raw( $stream );
        $dict = self::dict( $dict );
        $data = $data ? $this->decode( $dict, $this->bytes( $data[0], $data[1] ) ) : '';
        $head = preg_split( '/\s+/', trim( substr( $data, 0, (int) $dict['First'] ) ) );
        // Large magazines have thousands of object streams: keep only the last few decoded.
        $this->streams            = array_slice( $this->streams, -30, null, true );
        $this->streams[ $stream ] = array( $head, substr( $data, (int) $dict['First'] ) );
      }
      list( $head, $body ) = $this->streams[ $stream ];
      if ( ! isset( $head[ 2 * $index + 1 ] ) ) {
        return array( 'null', null );
      }
      $from = (int) $head[ 2 * $index + 1 ];
      $to   = isset( $head[ 2 * $index + 3 ] ) ? (int) $head[ 2 * $index + 3 ] : strlen( $body );
      return array( trim( substr( $body, $from, $to - $from ) ), null );
    }
    return array( 'null', null );
  }

  /** Bytes of an object's stream ('' when it has none). */
  public function stream( $num ) {
    $at = $this->raw( $num )[1];
    return $at ? $this->bytes( $at[0], $at[1] ) : '';
  }

  private function get( $num ) {
    return $this->raw( $num )[0];
  }

  /**
   * Follows a reference: the value text of "12 0 R", or the text itself.
   */
  private function resolve( $value ) {
    return preg_match( '/^(\d+)\s+\d+\s+R$/', trim( $value ), $r ) ? $this->get( (int) $r[1] ) : $value;
  }

  private function decode( $dict, $data ) {
    $filter = isset( $dict['Filter'] ) ? $dict['Filter'] : '';
    if ( false !== strpos( $filter, 'FlateDecode' ) ) {
      $out  = @gzuncompress( $data ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- some files have raw deflate; try that next.
      $data = false !== $out ? $out : (string) @gzinflate( substr( $data, 2 ) ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
    } elseif ( '' !== $filter ) {
      throw new Exception( 'filter ' . $filter );
    }
    $parms = isset( $dict['DecodeParms'] ) ? self::dict( $dict['DecodeParms'] ) : array();
    if ( isset( $parms['Predictor'] ) && (int) $parms['Predictor'] >= 10 ) {
      $cols = isset( $parms['Columns'] ) ? (int) $parms['Columns'] : 1;
      $out  = '';
      $prev = str_repeat( "\0", $cols );
      foreach ( str_split( $data, $cols + 1 ) as $row ) {
        $type = ord( $row[0] );
        $row  = substr( $row, 1 );
        $cur  = '';
        for ( $i = 0; $i < strlen( $row ); $i++ ) {
          $left = $i > 0 ? ord( $cur[ $i - 1 ] ) : 0;
          $up   = ord( $prev[ $i ] );
          $diag = $i > 0 ? ord( $prev[ $i - 1 ] ) : 0;
          $x    = ord( $row[ $i ] );
          if ( 1 === $type ) {
            $x += $left;
          } elseif ( 2 === $type ) {
            $x += $up;
          } elseif ( 3 === $type ) {
            $x += ( $left + $up ) >> 1;
          } elseif ( 4 === $type ) {
            $p  = $left + $up - $diag;
            $pa = abs( $p - $left );
            $pb = abs( $p - $up );
            $pc = abs( $p - $diag );
            $x += ( $pa <= $pb && $pa <= $pc ) ? $left : ( $pb <= $pc ? $up : $diag );
          }
          $cur .= chr( $x & 255 );
        }
        $out .= $cur;
        $prev = str_pad( $cur, $cols, "\0" );
      }
      $data = $out;
    }
    return $data;
  }

  // ---- PDF syntax helpers --------------------------------------------------------------------

  /**
   * Where the PDF value starting at $at ends (after a dictionary, array, string or plain token).
   */
  public static function value_end( $s, $at ) {
    $len = strlen( $s );
    while ( $at < $len && ctype_space( $s[ $at ] ) ) {
      $at++;
    }
    if ( $at >= $len ) {
      return $len;
    }
    $c = $s[ $at ];
    if ( '(' === $c ) {
      return self::string_end( $s, $at );
    }
    if ( '[' === $c || '<<' === substr( $s, $at, 2 ) ) {
      // Dictionary or array: count nesting, skipping strings, hex strings and comments.
      $depth = 0;
      for ( $i = $at; $i < $len; $i++ ) {
        $c = $s[ $i ];
        if ( '(' === $c ) {
          $i = self::string_end( $s, $i ) - 1;
        } elseif ( '%' === $c ) {
          $i = strcspn( $s, "\r\n", $i ) + $i;
        } elseif ( '<' === $c && '<' === ( $s[ $i + 1 ] ?? '' ) ) {
          $depth++;
          $i++;
        } elseif ( '>' === $c && '>' === ( $s[ $i + 1 ] ?? '' ) ) {
          $depth--;
          $i++;
          if ( 0 === $depth ) {
            return $i + 1;
          }
        } elseif ( '<' === $c ) {
          $i = (int) strpos( $s, '>', $i );
        } elseif ( '[' === $c ) {
          $depth++;
        } elseif ( ']' === $c ) {
          $depth--;
          if ( 0 === $depth ) {
            return $i + 1;
          }
        }
      }
      return $len;
    }
    if ( '<' === $c ) {
      return (int) strpos( $s, '>', $at ) + 1;
    }
    if ( preg_match( '/\G\d+\s+\d+\s+R\b/', $s, $m, 0, $at ) ) {
      return $at + strlen( $m[0] );
    }
    // Name, number, true, false, null: up to the next space or delimiter.
    $i = $at + 1;
    while ( $i < $len && ! ctype_space( $s[ $i ] ) && false === strpos( '/[]<>()%', $s[ $i ] ) ) {
      $i++;
    }
    return $i;
  }

  private static function string_end( $s, $at ) {
    $len = strlen( $s );
    for ( $p = 0, $i = $at; $i < $len; $i++ ) {
      if ( '\\' === $s[ $i ] ) {
        $i++;
      } elseif ( '(' === $s[ $i ] ) {
        $p++;
      } elseif ( ')' === $s[ $i ] && 0 === --$p ) {
        return $i + 1;
      }
    }
    return $len;
  }

  /**
   * Top-level entries of a dictionary text, in order: key => value text.
   */
  public static function dict( $text ) {
    $text = trim( $text );
    $out  = array();
    if ( '<<' !== substr( $text, 0, 2 ) ) {
      return $out;
    }
    $text = substr( $text, 0, self::value_end( $text, 0 ) );
    $i   = 2;
    $end = strlen( $text ) - 2;
    while ( $i < $end ) {
      if ( ! preg_match( '/\G\s*\/([^\s\/\[\]<>()]+)/', $text, $m, 0, $i ) ) {
        break;
      }
      $i            += strlen( $m[0] );
      $v_end         = self::value_end( $text, $i );
      $out[ $m[1] ]  = trim( substr( $text, $i, $v_end - $i ) );
      $i             = $v_end;
    }
    return $out;
  }

  public static function array_items( $text ) {
    $text  = trim( $text );
    $items = array();
    for ( $i = 1, $end = strlen( $text ) - 1; $i < $end; ) {
      while ( $i < $end && ctype_space( $text[ $i ] ) ) {
        $i++;
      }
      if ( $i >= $end ) {
        break;
      }
      $v_end   = self::value_end( $text, $i );
      $items[] = trim( substr( $text, $i, $v_end - $i ) );
      $i       = max( $v_end, $i + 1 );
    }
    return $items;
  }

  private static function build_dict( $entries ) {
    $out = '<<';
    foreach ( $entries as $k => $v ) {
      $out .= '/' . $k . ' ' . $v . ' ';
    }
    return $out . '>>';
  }

  // ---- Pages ---------------------------------------------------------------------------------

  /**
   * Leaf pages in order: array( object number, inherited Resources/MediaBox/CropBox/Rotate ).
   */
  public function pages() {
    $catalog = self::dict( $this->resolve( $this->trailer['Root'] ) );
    $list    = array();
    if ( isset( $catalog['Pages'] ) ) {
      $this->walk( $catalog['Pages'], array(), $list, 0 );
    }
    return $list;
  }

  private function walk( $ref, $inherited, &$list, $depth ) {
    if ( $depth > 50 || ! preg_match( '/^(\d+)\s+\d+\s+R$/', trim( $ref ), $r ) ) {
      return;
    }
    $node = self::dict( $this->get( (int) $r[1] ) );
    foreach ( array( 'Resources', 'MediaBox', 'CropBox', 'Rotate' ) as $key ) {
      if ( isset( $node[ $key ] ) ) {
        $inherited[ $key ] = $node[ $key ];
      }
    }
    if ( isset( $node['Kids'] ) ) {
      foreach ( self::array_items( $this->resolve( $node['Kids'] ) ) as $kid ) {
        $this->walk( $kid, $inherited, $list, $depth + 1 );
      }
    } else {
      $list[] = array( (int) $r[1], $inherited );
    }
  }

  public function page_count() {
    return count( $this->pages() );
  }

  // ---- Writing -------------------------------------------------------------------------------

  /**
   * The preview copy: the cover and pages $start to $start + $count - 1 are real, every other page is a placeholder.
   * Written object by object, so a large magazine does not need to fit in memory.
   *
   * @param int      $start First real page (1-based).
   * @param int      $count Number of real pages.
   * @param string   $note  Text on the placeholder pages (plain ASCII).
   * @param resource $to    Open file the copy is written to.
   */
  public function build( $start, $count, $note, $to ) {
    $pages = $this->pages();
    if ( ! $pages ) {
      throw new Exception( 'no pages' );
    }
    $leaves = array();
    foreach ( $pages as $p ) {
      $leaves[ $p[0] ] = true;
    }
    $window = array();
    foreach ( $pages as $i => $p ) {
      // The cover stays real too, so cover cards and thumbnails never show a placeholder.
      if ( 0 === $i || ( $i + 1 >= $start && $i + 1 < $start + $count ) ) {
        $window[ $p[0] ] = true;
      }
    }
    $at      = 0;
    $offsets = array();
    $put     = function ( $bytes ) use ( $to, &$at ) {
      if ( strlen( $bytes ) !== fwrite( $to, $bytes ) ) { // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fwrite
        throw new Exception( 'disk full' );
      }
      $at += strlen( $bytes );
    };
    $write = function ( $num, $value, $stream = null ) use ( $put, $to, &$at, &$offsets ) {
      $offsets[ $num ] = $at;
      if ( $stream ) {
        $length          = max( 0, min( $stream[1], $this->size - $stream[0] ) );
        $entries         = self::dict( $value );
        $entries['Length'] = $length;
        $put( $num . " 0 obj\n" . self::build_dict( $entries ) . "\nstream\n" );
        fseek( $this->file, $stream[0] );
        if ( $length && stream_copy_to_stream( $this->file, $to, $length ) !== $length ) {
          throw new Exception( 'disk full' );
        }
        $at += $length;
        $put( "\nendstream\nendobj\n" );
      } else {
        $put( $num . " 0 obj\n" . $value . "\nendobj\n" );
      }
    };
    $put( "%PDF-1.7\n%\xE2\xE3\xCF\xD3\n" );
    $write( 3, '<</Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding>>' );
    $map  = array();
    $next = 4;
    // Copies an object and everything it refers to; references to pages outside the window become null.
    $copy = function ( $num ) use ( &$copy, $write, &$map, &$next, $leaves, $window ) {
      if ( isset( $leaves[ $num ] ) && ! isset( $window[ $num ] ) ) {
        return null;
      }
      if ( isset( $map[ $num ] ) ) {
        return $map[ $num ];
      }
      $new         = $next++;
      $map[ $num ] = $new;
      list( $value, $stream ) = $this->raw( $num );
      $write( $new, $this->renumber( self::without_private( $value ), $copy ), $stream );
      return $new;
    };
    foreach ( $pages as $p ) {
      if ( isset( $window[ $p[0] ] ) ) {
        $map[ $p[0] ] = $next++;
      }
    }
    $kids = array();
    foreach ( $pages as $p ) {
      list( $num, $inherited ) = $p;
      $own = self::dict( $this->get( $num ) );
      if ( isset( $window[ $num ] ) ) {
        $entries = array();
        foreach ( $own + $inherited as $k => $v ) {
          if ( ! in_array( $k, array( 'Parent', 'PieceInfo', 'B' ), true ) ) {
            $entries[ $k ] = $this->renumber( $v, $copy );
          }
        }
        $entries['Parent'] = '2 0 R';
        $write( $map[ $num ], self::build_dict( $entries ) );
        $kids[] = $map[ $num ] . ' 0 R';
        continue;
      }
      $box = isset( $own['MediaBox'] ) ? $own['MediaBox'] : ( isset( $inherited['MediaBox'] ) ? $inherited['MediaBox'] : '[0 0 612 792]' );
      $box = $this->resolve( $box );
      $dim = array_map( 'floatval', self::array_items( $box ) ) + array( 0, 0, 612, 792 );
      $x   = max( 20, ( $dim[0] + $dim[2] ) / 2 - strlen( $note ) * 4.5 );
      $y   = ( $dim[1] + $dim[3] ) / 2;
      $txt = 'BT /F1 16 Tf 0.35 g ' . round( $x, 1 ) . ' ' . round( $y, 1 ) . ' Td (' . addcslashes( $note, '()\\' ) . ') Tj ET';
      $c   = $next++;
      $write( $c, '<</Length ' . strlen( $txt ) . ">>\nstream\n" . $txt . "\nendstream" );
      $new = $next++;
      $write( $new, '<</Type /Page /Parent 2 0 R /MediaBox ' . $box . ' /Resources <</Font <</F1 3 0 R>>>> /Contents ' . $c . ' 0 R>>' );
      $kids[] = $new . ' 0 R';
    }
    // Which layers are hidden is kept in the catalog; without it a layered magazine would show them all.
    $catalog = self::dict( $this->resolve( $this->trailer['Root'] ) );
    $layers  = isset( $catalog['OCProperties'] ) ? ' /OCProperties ' . $this->renumber( $catalog['OCProperties'], $copy ) : '';
    $write( 1, '<</Type /Catalog /Pages 2 0 R' . $layers . '>>' );
    $write( 2, '<</Type /Pages /Count ' . count( $kids ) . ' /Kids [' . implode( ' ', $kids ) . ']>>' );
    ksort( $offsets );
    $xref  = $at;
    $table = 'xref' . "\n0 " . ( count( $offsets ) + 1 ) . "\n0000000000 65535 f \n";
    foreach ( $offsets as $offset ) {
      $table .= sprintf( "%010d 00000 n \n", $offset );
    }
    $put( $table . 'trailer' . "\n<</Size " . ( count( $offsets ) + 1 ) . " /Root 1 0 R>>\nstartxref\n" . $xref . "\n%%EOF\n" );
  }

  /** Design programs can keep the whole document in a page's private data (PieceInfo): readers must not get that. */
  private static function without_private( $value ) {
    if ( false === strpos( $value, '/PieceInfo' ) ) {
      return $value;
    }
    $entries = self::dict( $value );
    if ( ! isset( $entries['PieceInfo'] ) ) {
      return $value;
    }
    unset( $entries['PieceInfo'] );
    return self::build_dict( $entries );
  }

  /**
   * Rewrites "n g R" references in a value (never inside strings), copying each referenced object.
   */
  private function renumber( $value, $copy ) {
    $parts = preg_split( '/(\((?:[^\\\\()]++|\\\\.)*+\))/s', $value, -1, PREG_SPLIT_DELIM_CAPTURE );
    foreach ( $parts as $i => $part ) {
      if ( 1 === $i % 2 ) {
        continue;
      }
      $parts[ $i ] = preg_replace_callback(
        '/(?<![\w.])(\d+)\s+(\d+)\s+R\b/',
        function ( $m ) use ( $copy ) {
          $new = $copy( (int) $m[1] );
          return null === $new ? 'null' : $new . ' 0 R';
        },
        $part
      );
    }
    return implode( '', $parts );
  }

  // ---- The reader's free pages ----------------------------------------------------------------

  const COOKIE = 'cb_free';

  /** Link to a book page: the free preview of a first-time reader starts at that page. */
  public static function share_url( $book_id, $page, $url ) {
    return add_query_arg( 'cb_from', (int) $page, remove_query_arg( array( 'cb_from', 'cb_key', 'cb_fresh' ), $url ) );
  }

  /** Page asked for by a page link (?cb_from=10) in the current request, or 0. */
  public static function shared_start( $book_id ) {
    return isset( $_GET['cb_from'] ) ? absint( $_GET['cb_from'] ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- a public page number.
  }

  /**
   * Where this reader's one free preview of a book starts. The first preview a reader opens is kept: in the
   * account of signed-in readers, and for 30 days in a signed cookie in a guest's own browser. Not by IP
   * address: behind a CDN, an office network or mobile data, many readers share one.
   *
   * @param int      $book_id   Book ID.
   * @param int|null $requested Page the reader asks for; null when no page is asked for.
   * @param bool     $keep      Remember the answer (when the free pages are really sent).
   *
   * @return int Start page, or 0 when this reader has not opened a preview yet and none is requested.
   */
  public static function reader_start( $book_id, $requested = null, $keep = false ) {
    $user   = get_current_user_id();
    $meta   = $user ? get_user_meta( $user, 'cb_window', true ) : array();
    $meta   = is_array( $meta ) ? $meta : array();
    $cookie = self::cookie();
    $start  = isset( $meta[ $book_id ] ) ? (int) $meta[ $book_id ] : ( isset( $cookie[ $book_id ] ) ? $cookie[ $book_id ] : 0 );
    if ( ! $start && null !== $requested ) {
      $start = self::allowed_start( $book_id, max( 1, (int) $requested ), $keep );
    }
    if ( ! $start || ! $keep ) {
      return $start;
    }
    // Signing in, signing up or signing out does not open a second free preview: account and browser keep the same one.
    if ( $user && ( ! isset( $meta[ $book_id ] ) || (int) $meta[ $book_id ] !== $start ) ) {
      $meta[ $book_id ] = $start;
      update_user_meta( $user, 'cb_window', $meta );
    }
    if ( ! isset( $cookie[ $book_id ] ) || $cookie[ $book_id ] !== $start ) {
      unset( $cookie[ $book_id ] );
      self::set_cookie( array( $book_id => $start ) + $cookie );
    }
    return $start;
  }

  /** Free previews opened in this browser: book ID => start page. */
  private static function cookie() {
    $parts = isset( $_COOKIE[ self::COOKIE ] ) && is_string( $_COOKIE[ self::COOKIE ] ) ? explode( '.', sanitize_text_field( wp_unslash( $_COOKIE[ self::COOKIE ] ) ), 2 ) : array();
    // Signed, so a reader cannot choose new free pages by editing the cookie.
    if ( 2 !== count( $parts ) || ! hash_equals( substr( wp_hash( 'cb_free|' . $parts[1] ), 0, 16 ), $parts[0] ) ) {
      return array();
    }
    $list = array();
    foreach ( explode( '_', $parts[1] ) as $pair ) {
      $pair = array_map( 'absint', explode( '-', $pair ) );
      if ( 2 === count( $pair ) && $pair[0] && $pair[1] ) {
        $list[ $pair[0] ] = $pair[1];
      }
    }
    return $list;
  }

  private static function set_cookie( $list ) {
    $pairs = array();
    foreach ( array_slice( $list, 0, 150, true ) as $book => $start ) { // a cookie holds at most 4 KB
      $pairs[] = $book . '-' . $start;
    }
    $value = implode( '_', $pairs );
    $value = substr( wp_hash( 'cb_free|' . $value ), 0, 16 ) . '.' . $value;
    $_COOKIE[ self::COOKIE ] = $value;
    if ( ! headers_sent() ) {
      setcookie( self::COOKIE, $value, array( 'expires' => time() + 30 * DAY_IN_SECONDS, 'path' => COOKIEPATH ? COOKIEPATH : '/', 'domain' => COOKIE_DOMAIN ? COOKIE_DOMAIN : '', 'secure' => is_ssl(), 'httponly' => true, 'samesite' => 'Lax' ) );
    }
  }

  /**
   * A reader without a preview yet may start anywhere, but one address cannot collect a whole book by clearing its
   * cookies: after a few different starting pages, new previews from it start at the cover for 30 days.
   */
  private static function allowed_start( $book_id, $start, $keep ) {
    if ( $start < 2 ) {
      return 1;
    }
    $key    = 'cb_starts_' . md5( Corporate_Book::client_ip() . '|' . $book_id );
    $starts = get_transient( $key );
    $starts = is_array( $starts ) ? $starts : array();
    if ( in_array( $start, $starts, true ) ) {
      return $start;
    }
    if ( count( $starts ) >= (int) apply_filters( 'corporate_book_previews_per_address', 5 ) ) {
      return 1;
    }
    if ( $keep ) {
      $starts[] = $start;
      set_transient( $key, $starts, 30 * DAY_IN_SECONDS );
    }
    return $start;
  }

  // ---- Files ---------------------------------------------------------------------------------

  /**
   * Number of pages of a PDF file, remembered per file version; 0 when it cannot be read.
   */
  public static function count_pages( $path ) {
    $key    = 'cb_pages_' . md5( $path . '|' . @filemtime( $path ) . '|2' ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
    $cached = get_transient( $key );
    if ( false !== $cached ) {
      return (int) $cached;
    }
    $count = 0;
    $file  = @fopen( $path, 'rb' ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged, WordPress.WP.AlternativeFunctions.file_system_operations_fopen
    if ( $file ) {
      try {
        $count = ( new self( $file ) )->page_count();
      } catch ( Throwable $e ) {
        $count = 0;
      }
      fclose( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose
    }
    set_transient( $key, $count, $count ? MONTH_IN_SECONDS : HOUR_IN_SECONDS );
    return $count;
  }

  /**
   * Path of the cached preview copy for a window, built when missing; '' when the PDF cannot be read.
   */
  public static function file( $path, $start, $count, $note ) {
    $dir = trailingslashit( dirname( $path ) ) . 'cb-windows';
    if ( ! is_dir( $dir ) && ! wp_mkdir_p( $dir ) ) {
      return '';
    }
    if ( ! file_exists( $dir . '/index.php' ) ) {
      file_put_contents( $dir . '/index.php', '<?php // Silence is golden.' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
    }
    $file = $dir . '/' . md5( $path . '|' . @filemtime( $path ) . '|' . $start . '|' . $count . '|' . $note . '|2' ) . '.pdf'; // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
    // phpcs:disable WordPress.WP.AlternativeFunctions, WordPress.PHP.NoSilencedErrors.Discouraged -- streams a large file that is made and kept by this plugin.
    if ( is_file( $file ) ) {
      if ( filemtime( $file ) < time() - DAY_IN_SECONDS ) {
        @touch( $file ); // still in use
      }
      return $file;
    }
    // Written under another name first: a second reader must never get a half-made copy.
    $temp = $file . '.' . uniqid( '', true );
    $from = @fopen( $path, 'rb' );
    $to   = @fopen( $temp, 'wb' );
    $done = false;
    if ( $from && $to ) {
      try {
        ( new self( $from ) )->build( $start, $count, $note, $to );
        $done = true;
      } catch ( Throwable $e ) {
        $done = false;
      }
    }
    $from && fclose( $from );
    $done = $to && fclose( $to ) && $done && @rename( $temp, $file );
    if ( ! $done ) {
      @unlink( $temp );
      return '';
    }
    self::clean( $dir );
    return $file;
    // phpcs:enable
  }

  /** Keeps the 40 preview copies used last: every starting page is another copy, and disk space is limited. */
  private static function clean( $dir ) {
    $files = array();
    foreach ( (array) glob( $dir . '/*.pdf*' ) as $file ) {
      $files[ $file ] = (int) @filemtime( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
    }
    arsort( $files );
    foreach ( array_slice( array_keys( $files ), 40 ) as $file ) {
      wp_delete_file( $file );
    }
  }
}
