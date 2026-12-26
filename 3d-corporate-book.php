<?php
// @formatter:off
/**
 * Plugin Name: Corporate Book
 * Description: Realistic 3D Corporate Books, PDF viewer and PDF embed for WordPress.
 *
 * Version: 1.3.1
 * Text Domain: 3d-corporate-book
 * Author: aditya
 * License: GPLv2 or later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 *
 * Modified version of a GPLv2-or-later work. Modified 2026-11-12.
 *
 */
// @formatter:on

// Exit if accessed directly.
if ( !defined( 'ABSPATH' ) ) {
  exit;
}

if ( !class_exists( 'Corporate_Book' ) ) {
  /**
   * Main Corporate Book plugin class.
   *
   * @since   1.0.0
   *
   * @package Corporate_Book
   * @author  Deepak Ghimire
   */
  class Corporate_Book {

    /**
     * Holds the singleton class object.
     *
     * @since 1.0.0
     *
     * @var object
     */
    public static $instance;

    /**
     * Plugin version
     *
     * @since 1.0.0
     *
     * @var string
     */
    public $version = '1.3.1';

    /**
     * The name of the plugin.
     *
     * @since 1.0.0
     *
     * @var string
     */
    public $plugin_name = 'corporateBook';

    /**
     * Unique plugin slug identifier.
     *
     * @since 1.0.0
     *
     * @var string
     */
    public $plugin_slug = 'corporate_book';
    /**
     * Plugin file.
     *
     * @since 1.0.0
     *
     * @var string
     */
    public $file = __FILE__;

    /**
     * Default values.
     *
     * @since 1.2.6
     *
     * @var string
     */
    public $defaults;

    /**
     * Primary class constructor.
     *
     * @since 1.0.0
     */
    public $settings_text;
    public $external_translate;
    public $selective_script_loading;
    public function __construct() {
      // Asset URLs end in ?ver=1.2.0.<release time>: every uploaded release busts browser and page caches,
      // so readers never get new PHP with old scripts and styles.
      $this->version .= '.' . (int) filemtime( __FILE__ );

      $this->settings_text = array();
      $this->external_translate = false;
      // Load the plugin.
      add_action( 'init', array( $this, 'init' ), 0 );

    }

    /**
     * Loads the plugin into WordPress.
     *
     * @since 1.0.0
     */
    public function init() {

      $this->defaults = array(

          'text_toggle_sound'      => __( "Turn on/off Sound", '3d-corporate-book' ),
          'text_toggle_thumbnails' => __( "Toggle Thumbnails", '3d-corporate-book' ),
          'text_toggle_outline'    => __( "Toggle Outline/Bookmark", '3d-corporate-book' ),
          'text_previous_page'     => __( "Previous Page", '3d-corporate-book' ),
          'text_next_page'         => __( "Next Page", '3d-corporate-book' ),
          'text_toggle_fullscreen' => __( "Toggle Fullscreen", '3d-corporate-book' ),
          'text_zoom_in'           => __( "Zoom In", '3d-corporate-book' ),
          'text_zoom_out'          => __( "Zoom Out", '3d-corporate-book' ),
          'text_toggle_help'       => __( "Toggle Help", '3d-corporate-book' ),
          'text_single_page_mode'  => __( "Single Page Mode", '3d-corporate-book' ),
          'text_double_page_mode'  => __( "Double Page Mode", '3d-corporate-book' ),
          'text_goto_first_page'   => __( "Goto First Page", '3d-corporate-book' ),
          'text_goto_last_page'    => __( "Goto Last Page", '3d-corporate-book' ),
          'text_share'             => __( "Share", '3d-corporate-book' ),
          'text_mail_subject'      => __( "I wanted you to see this Corporate Book", '3d-corporate-book' ),
          'text_mail_body'         => __( "Check out this site {{url}}", '3d-corporate-book' ),
          'text_loading'           => __( "Corporate Book: Loading ", '3d-corporate-book' ),

          'external_translate' => array(
              'std'     => 'false',
          ),
          'more_controls'      => array(
              'std'         => "pageMode,startPage,endPage,sound",
          ),
          'hide_controls'      => array(
              'std'         => "",
          ),
          'scroll_wheel'       => array(
              'std'     => 'false',
          ),
          'bg_color'           => array(
              'std'         => "#777",
              'title'       => __( 'Background Color', '3d-corporate-book' ),
              'desc'        => __( 'Background color in hexadecimal format eg:<code>#FFF</code> or <code>#666666</code>', '3d-corporate-book' ),
              'placeholder' => 'Example: #ffffff',
              'type'        => 'text'
          ),
          'bg_image'           => array(
              'std'            => "",
              'class'          => '',
              'title'          => __( 'Background Image', '3d-corporate-book' ),
              'desc'           => __( 'Background image JPEG or PNG format:', '3d-corporate-book' ),
              'placeholder'    => __( 'Select an image', '3d-corporate-book' ),
              'type'           => 'upload',
              'button-tooltip' => __( 'Select Background Image', '3d-corporate-book' ),
              'button-text'    => __( 'Select Image', '3d-corporate-book' ),
          ),
          'height'             => array(
              'std'         => "auto",
              'title'       => __( 'Container Height', '3d-corporate-book' ),
              'desc'        => __( 'Height of the Corporate Book container when in embed mode.', '3d-corporate-book' ),
              'placeholder' => 'Example: 500',
              'type'        => 'text'
          ),
          'padding_left'       => array(
              'std'         => "20",
          ),
          'padding_right'      => array(
              'std'         => "20",
          ),
          'duration'           => array(
              'std'         => 800,
              'class'       => '',
              'title'       => __( 'Flip Duration', '3d-corporate-book' ),
              'desc'        => __( 'Time in milliseconds eg:<code>1000</code>for 1second', '3d-corporate-book' ),
              'placeholder' => 'Example: 1000',
              'type'        => 'number'
          ),
          'zoom_ratio'         => array(
              'std'         => 1.5,
          ),
          'stiffness'          => array(
              'std'         => 3,
          ),
          'auto_sound'         => array(
              'std'     => 'false',
              'choices' => array(
                  'global' => __( 'Global Setting', '3d-corporate-book' ),
                  'true'   => __( 'On', '3d-corporate-book' ),
                  'false'  => __( 'Off', '3d-corporate-book' )
              ),
              'class'   => '',
              'title'   => __( 'Auto Enable Sound', '3d-corporate-book' ),
              'desc'    => __( 'Sound will play from the start.', '3d-corporate-book' ),
          ),
        'enable_search'              => array(
          'std'       => 'false',
        ),
          'enable_annotation'  => array(
              'std'     => 'false',
          ),
          'enable_analytics'   => array(
              'std'     => 'false',
          ),
          'webgl'              => array(
              'std'     => 'true',
              'choices' => array(
                  'global' => __( 'Global Setting', '3d-corporate-book' ),
                  'true'   => __( 'WebGL 3D', '3d-corporate-book' ),
                  'false'  => __( 'CSS 3D/2D', '3d-corporate-book' )
              ),
              'title'   =>  __( '3D or 2D', '3d-corporate-book' ),
              'desc'    =>  __( 'Choose the mode of display. WebGL for realistic 3d', '3d-corporate-book' ),
          ),
          'hard'               => array(
              'std'     => 'none',
              'choices' => array(
                  'global' => __( 'Global Setting', '3d-corporate-book' ),
                  'cover'  => __( 'Cover Pages', '3d-corporate-book' ),
                  'all'    => __( 'All Pages', '3d-corporate-book' ),
                  'none'   => __( 'None', '3d-corporate-book' )
              ),
              'class'   => '',
              'title'   => __( 'Hard Pages', '3d-corporate-book' ),
              'desc'    => __( 'Choose which pages to act as hard.(Only in CSS mode)', '3d-corporate-book' ),
          ),
          'direction'          => array(
              'std'     => 1,
              'choices' => array(
                  1 => __( 'Left to Right', '3d-corporate-book' ),
                  2 => __( 'Right to Left', '3d-corporate-book' )
              ),
              'title'   => __( 'Direction', '3d-corporate-book' ),
              'desc'    => __( 'Left to Right or Right to Left.', '3d-corporate-book' ),
          ),
          'source_type'        => array(
              'std'     => 'pdf',
              'choices' => array(
                  'pdf'   => __( 'PDF File', '3d-corporate-book' ),
                  'image' => __( 'Images', '3d-corporate-book' )
              ),
              'title'   => __( 'Book Source Type', '3d-corporate-book' ),
              'desc'    => __( 'Choose the source of this book. "PDF" for pdf files. "Images" for image files.', '3d-corporate-book' ),
          ),
          'pdf_source'         => array(
              'std'            => "",
              'title'          => __( 'PDF File', '3d-corporate-book' ),
              'desc'           => __( 'Choose a PDF File to use as source for the book.', '3d-corporate-book' ),
              'placeholder'    => __( 'Select a PDF File', '3d-corporate-book' ),
              'type'           => 'upload',
              'button-tooltip' => __( 'Select a PDF File', '3d-corporate-book' ),
              'button-text'    => __( 'Select PDF', '3d-corporate-book' ),
              'condition'      => 'corporate_book_source_type:is(pdf)',
              'class'          => 'hide-on-fail'
          ),
          'pdf_thumb'          => array(
              'std'            => "",
              'title'          => __( 'PDF Thumbnail Image', '3d-corporate-book' ),
              'desc'           => __( 'Choose an image file for PDF thumb.', '3d-corporate-book' ),
              'placeholder'    => __( 'Select an image', '3d-corporate-book' ),
              'type'           => 'upload',
              'button-tooltip' => __( 'Select PDF Thumb Image', '3d-corporate-book' ),
              'button-text'    => __( 'Select image', '3d-corporate-book' ),
              'condition'      => 'corporate_book_source_type:is(pdf)',
              'class'          => 'hide-on-fail'
          ),
          'overwrite_outline'  => array(
              'std'       => 'false', //isset mis-interprets 0 and false differently than expected
              'choices'   => array(
                  'true'  => __( 'On', '3d-corporate-book' ),
                  'false' => __( 'Off', '3d-corporate-book' )
              ),
              'class'     => '',
              'title'     => __( 'Overwrite PDF Outline', '3d-corporate-book' ),
              'desc'      => __( 'Choose if PDF Outline will overwritten.', '3d-corporate-book' ),
              'condition' => 'corporate_book_source_type:is(pdf)'
          ),
          'auto_outline'       => array(
              'std'     => 'false', //isset mis-interprets 0 and false differently than expected
              'choices' => array(
                  'true'  => __( 'On', '3d-corporate-book' ),
                  'false' => __( 'Off', '3d-corporate-book' )
              ),
              'class'   => '',
              'title'   => __( 'Auto Enable Outline', '3d-corporate-book' ),
              'desc'    => __( 'Choose if outline will be auto enabled on start.', '3d-corporate-book' ),
          ),
          'auto_thumbnail'     => array(
              'std'     => 'false', //isset mis-interprets 0 and false differently than expected
              'choices' => array(
                  'true'  => __( 'On', '3d-corporate-book' ),
                  'false' => __( 'Off', '3d-corporate-book' )
              ),
              'class'   => '',
              'title'   => __( 'Auto Enable Thumbnail', '3d-corporate-book' ),
              'desc'    => __( 'Choose if thumbnail will be auto enabled on start.Note : Either thumbnail or outline will be active at a time.)', '3d-corporate-book' ),
          ),
          'page_mode'          => array(
              'std'     => '0',
              'choices' => array(
                  'global' => __( 'Global Setting', '3d-corporate-book' ),
                  '0'      => __( 'Auto', '3d-corporate-book' ),
                  '1'      => __( 'Single Page', '3d-corporate-book' ),
                  '2'      => __( 'Double Page', '3d-corporate-book' ),
              ),
              'class'   => '',
              'title'   => __( 'Page Mode', '3d-corporate-book' ),
              'desc'    => __( 'Choose whether you want single mode or double page mode. Recommended Auto', '3d-corporate-book' ),
          ),

          'page_size'         => array(
              'std'     => '0',
              'choices' => array(
                  '0' => __( 'Auto', '3d-corporate-book' ),
                  '1' => __( 'Single Page', '3d-corporate-book' ),
                  '2' => __( 'Double Internal Page', '3d-corporate-book' ),
              ),
              'class'   => '',
              'title'   => __( 'Page Size', '3d-corporate-book' ),
              'desc'    => __( 'Choose whether Layout is single page mode or double internal. Recommended Auto if PDF file', '3d-corporate-book' ),
          ),
          'single_page_mode'  => array(
              'std'     => '0',
              'choices' => array(
                  'global' => __( 'Global Setting', '3d-corporate-book' ),
                  '0'      => __( 'Auto', '3d-corporate-book' ),
                  '1'      => __( 'Normal Zoom', '3d-corporate-book' ),
                  '2'      => __( 'Booklet Mode', '3d-corporate-book' ),
              ),
              'class'   => '',
              'title'   => __( 'Single Page Mode', '3d-corporate-book' ),
              'desc'    => __( 'Choose how the single page will behave. If set to Auto, then in mobiles single page mode will be in Booklet mode.', '3d-corporate-book' ),
          ),
          'controls_position' => array(
              'std'     => 'bottom',
              'choices' => array(
                  'global' => __( 'Global Setting', '3d-corporate-book' ),
                  'bottom' => __( 'Bottom', '3d-corporate-book' ),
                  'top'    => __( 'Top', '3d-corporate-book' ),
                  'hide'   => __( 'Hidden', '3d-corporate-book' ),
              ),
              'class'   => '',
              'title'   => __( 'Controls Position', '3d-corporate-book' ),
              'desc'    => __( 'Choose where you want to display the controls bar or not display at all.', '3d-corporate-book' ),
          ),
          'texture_size'      => array(
              'std'     => '1600',
              'choices' => array(
                'global' => __( 'Global Setting', '3d-corporate-book' ),
                '1024'   => '1024 px',
                '1400'   => '1400 px',
                '1600'   => '1600 px',
                '1800'   => '1800 px',
                '2048'   => '2048 px',
              ),
              'class'   => '',
              'title'   => __( 'Page Render Size', '3d-corporate-book' ),
              'desc'    => __( 'Choose the size of image to be generated.', '3d-corporate-book' ),
          ),
          'link_target'       => array(
              'std'     => '2',
          ),
          'share_prefix'      => array(
              'std'         => "corporate-book-",
          ),

          'share_slug' => array(
              'std'     => 'false',
          ),

          'attachment_lightbox' => array(
              'std'     => 'false',
          ),

          'range_size' => array(
              'std'     => '524288',
          ),
          'autoplay'   => array(
              'std'     => 'false',
              'choices' => array(
                  'global' => __( 'Global Setting', '3d-corporate-book' ),
                  'true'   => __( 'On', '3d-corporate-book' ),
                  'false'  => __( 'Off', '3d-corporate-book' )
              ),
              'class'   => '',
              'title'   => __( 'Enable AutoPlay', '3d-corporate-book' ),
              'desc'    => __( 'Enable AutoPlay in Corporate Book', '3d-corporate-book' ),
          ),

          'autoplay_start'    => array(
              'std'     => 'false',
              'choices' => array(
                  'global' => __( 'Global Setting', '3d-corporate-book' ),
                  'true'   => __( 'On', '3d-corporate-book' ),
                  'false'  => __( 'Off', '3d-corporate-book' )
              ),
              'class'   => '',
              'title'   => __( 'Enable AutoPlay Automatically', '3d-corporate-book' ),
              'desc'    => __( 'Enable AutoPlay automatically when Corporate Book loads', '3d-corporate-book' ),
          ),
          'autoplay_duration' => array(
              'std'         => 5000,
              'class'       => '',
              'title'       => __( 'Autoplay Duration', '3d-corporate-book' ),
              'desc'        => __( 'Time in milliseconds eg:<code>1000</code>for 1second', '3d-corporate-book' ),
              'placeholder' => 'Example: 5000',
              'type'        => 'number'
          ),
          'pages'             => array()
      );
      $this->defaults['viewerType']                = array(
        'std'     => 'flipbook',
        'choices' => array(
          'global'   => __( 'Global Setting', '3d-corporate-book' ),
          'reader'   => __( 'Vertical Reader', '3d-corporate-book' ),
          'flipbook' => __( 'Flipbook', '3d-corporate-book' ),
          'slider'   => __( 'Slider', '3d-corporate-book' )
        ),
        'title'   => __( 'Viewer Type', '3d-corporate-book' ),
        'desc'    => __( 'Choose the Viewer Type. Corporate Book or normal viewer', '3d-corporate-book' )
      );

      $this->defaults['selectiveScriptLoading'] = array(
        'std'     => 'true',
        'choices' => array(
          'true'  => 'True (Enable)',
          'false' => 'False (Disable)',
        ),
        'title'   => 'Selective Script Loading',
        'desc'    => 'Load Scripts only on pages where shortcodes are added. May not work properly in AJAX based themes. Also clear your CACHE PLUGIN CACHE!',
      );

      // TOP FEATURES: labels so these settings appear on the Global Settings page.
      $bool = array( 'true' => __( 'On', '3d-corporate-book' ), 'false' => __( 'Off', '3d-corporate-book' ) );
      $top_features = array(
          'scroll_wheel' => array( 'title' => __( 'Zoom on Mouse Scroll', '3d-corporate-book' ), 'choices' => $bool ),
          'zoom_ratio' => array( 'title' => __( 'Zoom Ratio', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => 'any' ) ),
          'stiffness' => array( 'title' => __( 'Paper Flexibility', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => 'any' ), 'desc' => __( 'Higher is stiffer paper (3D mode)', '3d-corporate-book' ) ),
          'padding_left' => array( 'title' => __( 'Stage Padding Left', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => 'any' ) ),
          'padding_right' => array( 'title' => __( 'Stage Padding Right', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => 'any' ) ),
          'more_controls' => array( 'title' => __( 'More Controls', '3d-corporate-book' ), 'type' => 'text', 'desc' => __( 'Comma separated, e.g. pageMode,startPage,endPage,sound', '3d-corporate-book' ) ),
          'hide_controls' => array( 'title' => __( 'Hide Controls', '3d-corporate-book' ), 'type' => 'text', 'desc' => __( 'Comma separated control names to hide', '3d-corporate-book' ) ),
          'enable_search' => array( 'title' => __( 'Search Control', '3d-corporate-book' ), 'choices' => $bool ),
          'share_prefix' => array( 'title' => __( 'Share Prefix', '3d-corporate-book' ), 'type' => 'text' ),
          'enable_annotation' => array( 'title' => __( 'PDF Links', '3d-corporate-book' ), 'choices' => $bool ),
          'link_target' => array( 'title' => __( 'PDF Links Target', '3d-corporate-book' ), 'choices' => array( '1' => __( 'Same Tab', '3d-corporate-book' ), '2' => __( 'New Tab', '3d-corporate-book' ) ) ),
          'range_size' => array( 'title' => __( 'PDF Partial Loading Size', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => 'any' ), 'desc' => __( 'Bytes loaded per PDF request, e.g. 524288 (512 KB)', '3d-corporate-book' ) ),
          'attachment_lightbox' => array( 'title' => __( 'PDF Attachment Page', '3d-corporate-book' ), 'choices' => $bool, 'desc' => __( 'Show PDF media attachment pages as a Corporate Book', '3d-corporate-book' ) ),
          'external_translate' => array( 'title' => __( 'Use Translation Plugin', '3d-corporate-book' ), 'choices' => $bool, 'desc' => __( 'True: use WordPress translations instead of the texts below', '3d-corporate-book' ) ),
          'enable_analytics' => array( 'title' => __( 'Google Analytics', '3d-corporate-book' ), 'choices' => $bool ),
      );
      foreach ( $top_features as $key => $meta ) {
        $this->defaults[ $key ] = array_merge( $this->defaults[ $key ], $meta );
      }
      // Subscription lock: readers sign in; only subscribers read past the free preview.
      $this->defaults['subscription_enable']          = array( 'std' => 'true', 'title' => __( 'Subscription Lock', '3d-corporate-book' ), 'desc' => __( 'Everyone reads the free preview; only subscribers read the rest.', '3d-corporate-book' ), 'choices' => $bool );
      $this->defaults['subscription_url']             = array( 'std' => '', 'title' => __( 'Subscribe Page Link', '3d-corporate-book' ), 'desc' => __( 'Link to your subscription page, shown when the preview ends.', '3d-corporate-book' ) . ' ' . __( 'Leave empty to use the Subscription page the plugin creates.', '3d-corporate-book' ), 'type' => 'url' );
      $this->defaults['subscription_preview_percent'] = array( 'std' => 10, 'title' => __( 'Free Preview (%)', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'min' => '1', 'max' => '100' ) );
      $this->defaults['subscription_preview_member']  = array( 'std' => '', 'title' => __( 'Free Preview After Sign In (%)', '3d-corporate-book' ), 'desc' => __( 'Optional reason to create a free account: signed-in readers without a subscription read this much of each book, for example 20. Empty = the same as guests.', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'min' => '0', 'max' => '100' ) );
      $this->defaults['subscription_free_days']       = array( 'std' => 0, 'title' => __( 'New Magazines Are Free For (days)', '3d-corporate-book' ), 'desc' => __( 'Every new magazine is free to read in full, without signing in, for this many days, counted from the day it is published. Then it locks by itself. 7 = the first 7 days, 0 = off. A magazine can have its own rule in its Book tab.', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'min' => '0', 'max' => '365' ) );
      $this->defaults['subscription_roles']           = array( 'std' => '', 'title' => __( 'Subscriber Roles', '3d-corporate-book' ), 'desc' => __( 'Comma separated roles that count as subscribed, set by your membership plugin, e.g. cb_member.', '3d-corporate-book' ), 'type' => 'text' );
      $this->defaults['subscription_login_shortcode'] = array( 'std' => '', 'title' => __( 'Social Login Shortcode', '3d-corporate-book' ), 'desc' => __( 'Shortcode of your social login plugin (Google, LinkedIn), e.g. [nextend_social_login]', '3d-corporate-book' ), 'type' => 'text' );
      $this->defaults['subscription']                 = array( 'std' => 'default', 'title' => __( 'Who Can Read It', '3d-corporate-book' ), 'desc' => __( 'The line below shows what readers get right now.', '3d-corporate-book' ), 'choices' => array(
          'default'  => __( 'Use the rule in Global Settings > Subscription', '3d-corporate-book' ),
          'days'     => __( 'Free for the first days after publishing, then subscribers only', '3d-corporate-book' ),
          'until'    => __( 'Free until a date, then subscribers only', '3d-corporate-book' ),
          'required' => __( 'Subscribers only, from the start', '3d-corporate-book' ),
          'free'     => __( 'Free for everyone, always', '3d-corporate-book' ),
      ) );
      $this->defaults['free_days']                    = array( 'std' => 7, 'title' => __( 'Free Days', '3d-corporate-book' ), 'desc' => __( 'Counted from the publish date; the publish day is day 1. Then it locks by itself.', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'min' => '1', 'max' => '365' ), 'condition' => 'corporate_book_subscription:is(days)', 'class' => 'hide-on-fail' );
      $this->defaults['free_until']                   = array( 'std' => '', 'title' => __( 'Last Free Day', '3d-corporate-book' ), 'desc' => __( 'Everyone reads this book free until the end of this day.', '3d-corporate-book' ), 'type' => 'date', 'condition' => 'corporate_book_subscription:is(until)', 'class' => 'hide-on-fail' );
      $this->defaults['subscription_free_until']      = array( 'std' => '', 'title' => __( 'Everyone Reads Free Until', '3d-corporate-book' ), 'desc' => __( 'Optional promotion: every book is free to read in full, without signing in, until the end of this day. Leave empty for none.', '3d-corporate-book' ), 'type' => 'date' );
      $this->defaults['text_sign_in']                 = __( 'Sign in', '3d-corporate-book' );
      $this->defaults['text_subscribe']               = __( 'Subscribe to read the full book', '3d-corporate-book' );
      $this->defaults['text_locked']                  = __( 'Your free preview has ended', '3d-corporate-book' );
      $this->defaults['text_subscribe_button']        = __( 'Subscribe', '3d-corporate-book' );
      $this->defaults['text_preview']                 = __( 'Read Magazine', '3d-corporate-book' );
      // Accounts and Razorpay payments inside the book.
      $this->defaults['subscription_signup']   = array( 'std' => 'true', 'title' => __( 'Sign Up in the Book', '3d-corporate-book' ), 'desc' => __( 'Lets readers create an account inside the book.', '3d-corporate-book' ), 'choices' => $bool );
      $this->defaults['signup_otp']            = array( 'std' => 'false', 'title' => __( 'Verify Email on Sign Up', '3d-corporate-book' ), 'desc' => __( 'Emails new readers a 6-digit code; the account is created only after they type it. Set up the email account below first, and use Send test email.', '3d-corporate-book' ), 'choices' => $bool );
      $this->defaults['smtp_host']             = array( 'std' => '', 'title' => __( 'SMTP Server', '3d-corporate-book' ), 'desc' => __( 'Sends all site emails through this mail server, e.g. smtp.gmail.com, smtp.office365.com or smtp.hostinger.com. Leave empty to use the server\'s own mail.', '3d-corporate-book' ) );
      $this->defaults['smtp_port']             = array( 'std' => '587', 'title' => __( 'SMTP Port', '3d-corporate-book' ), 'desc' => __( '587 with TLS (most providers) or 465 with SSL.', '3d-corporate-book' ), 'type' => 'number' );
      $this->defaults['smtp_secure']           = array( 'std' => 'tls', 'title' => __( 'SMTP Security', '3d-corporate-book' ), 'choices' => array( 'tls' => 'TLS', 'ssl' => 'SSL', 'none' => __( 'None', '3d-corporate-book' ) ) );
      $this->defaults['smtp_user']             = array( 'std' => '', 'title' => __( 'Email Address', '3d-corporate-book' ), 'desc' => __( 'The mailbox that sends the emails, e.g. noreply@yoursite.com. Codes and receipts come from this address.', '3d-corporate-book' ) );
      $this->defaults['smtp_pass']             = array( 'std' => '', 'title' => __( 'Password or App Password', '3d-corporate-book' ), 'desc' => __( 'For Gmail or Google Workspace, turn on 2-Step Verification and create an App Password (Google Account > Security > App passwords); paste the 16 letters here. Kept on the server.', '3d-corporate-book' ), 'type' => 'password' );
      $this->defaults['smtp_from_name']        = array( 'std' => '', 'title' => __( 'Sender Name', '3d-corporate-book' ), 'desc' => __( 'Shown as the sender, e.g. Business Magazine. Empty: the site name.', '3d-corporate-book' ) );
      $this->defaults['razorpay_key_id']       = array( 'std' => '', 'title' => __( 'Razorpay Key ID', '3d-corporate-book' ), 'desc' => __( 'From Razorpay Dashboard, Account and Settings, API Keys. Start with a Test Mode key.', '3d-corporate-book' ), 'type' => 'text' );
      $this->defaults['razorpay_key_secret']   = array( 'std' => '', 'title' => __( 'Razorpay Key Secret', '3d-corporate-book' ), 'desc' => __( 'Kept on the server; never sent to readers.', '3d-corporate-book' ), 'type' => 'password' );
      $this->defaults['subscription_currency'] = array( 'std' => 'INR', 'title' => __( 'Currency', '3d-corporate-book' ), 'choices' => array( 'INR' => 'INR (₹)', 'USD' => 'USD ($)', 'EUR' => 'EUR (€)', 'GBP' => 'GBP (£)', 'AED' => 'AED', 'SGD' => 'SGD', 'AUD' => 'AUD', 'CAD' => 'CAD' ) );
      $this->defaults['realistic']  = array( 'std' => 'false', 'title' => __( 'Realistic Book', '3d-corporate-book' ), 'desc' => __( '3D only: a hard cover, visible page edges, soft light and shadows, page corners that lift under the mouse, and pages readers can pull over with the mouse or a finger.', '3d-corporate-book' ), 'choices' => $bool );
      $this->defaults['paper_curl']        = array( 'std' => 'false', 'title' => __( 'Soft, Curling Paper', '3d-corporate-book' ), 'desc' => __( '3D only. Pages bow at the spine and curl as they turn, the strongest "real paper" effect.', '3d-corporate-book' ), 'choices' => $bool );
      $this->defaults['paper_curl_amount'] = array( 'std' => 25, 'title' => __( 'Curl Amount', '3d-corporate-book' ), 'desc' => __( '5 (firm paper) to 60 (very soft paper). Used when Soft, Curling Paper is on.', '3d-corporate-book' ) );
      $this->defaults['desk_tilt']         = array( 'std' => 'false', 'title' => __( 'Tilted on a Desk', '3d-corporate-book' ), 'desc' => __( '3D only. The book leans back and to the side in perspective, like it is lying on a table. Off: the book faces the reader straight on.', '3d-corporate-book' ), 'choices' => $bool );
      $this->defaults['desk_tilt_back']    = array( 'std' => 10, 'title' => __( 'Lean Back (degrees)', '3d-corporate-book' ), 'desc' => __( '0 to 30. Used when Tilted on a Desk is on.', '3d-corporate-book' ) );
      $this->defaults['desk_tilt_side']    = array( 'std' => -6, 'title' => __( 'Turn to the Side (degrees)', '3d-corporate-book' ), 'desc' => __( '-20 to 20. Negative turns left, positive turns right.', '3d-corporate-book' ) );
      $this->defaults['site_header'] = array( 'std' => 'true', 'title' => __( 'Site Header Bar', '3d-corporate-book' ), 'desc' => __( 'A bar at the top of every page with All Magazines, Subscription, Cart, My Account and a search box. Turn off if your theme menu already has these links.', '3d-corporate-book' ), 'choices' => $bool );
      $this->defaults['delete_data'] = array( 'std' => 'false', 'title' => __( 'Delete Settings on Uninstall', '3d-corporate-book' ), 'desc' => __( 'Off (recommended): settings, pages and the reader role stay when you delete the plugin, so uploading a new version keeps everything. On: deleting the plugin removes them.', '3d-corporate-book' ), 'choices' => $bool );
      $this->defaults['desk_scene'] = array( 'std' => 'false', 'title' => __( 'Reading Desk', '3d-corporate-book' ), 'desc' => __( 'Books lie on a walnut desk with a lamp, coffee, a pen and glasses, on the page and in the pop-up. Readers can switch the lamp on and off.', '3d-corporate-book' ), 'choices' => $bool );
      // Print copies: Global Settings > Shipping & Selling.
      $this->defaults['print_enable']     = array( 'std' => 'true', 'title' => __( 'Sell Print Copies', '3d-corporate-book' ), 'desc' => __( 'Readers can buy printed books with a cart and have them delivered in India.', '3d-corporate-book' ), 'choices' => $bool );
      $this->defaults['print_unit_cost']   = array( 'std' => '250', 'title' => __( 'Product Cost per Copy', '3d-corporate-book' ), 'desc' => __( 'What one printed copy costs you to make or buy, in rupees. Only used to work out your profit; readers never see it. A book can have its own cost.', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => 'any', 'min' => '0' ) );
      $this->defaults['print_pack_cost']   = array( 'std' => '10', 'title' => __( 'Packaging Cost per Order', '3d-corporate-book' ), 'desc' => __( 'Box or tamper-proof mailer, bubble wrap and tape for one order, in rupees. Only used to work out your profit.', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => 'any', 'min' => '0' ) );
      $this->defaults['print_copy_weight'] = array( 'std' => '200', 'title' => __( 'Weight of One Copy (g)', '3d-corporate-book' ), 'desc' => __( 'Grams. A book can have its own weight.', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => '1', 'min' => '0' ) );
      $this->defaults['print_pack_weight'] = array( 'std' => '50', 'title' => __( 'Box or Mailer Weight (g)', '3d-corporate-book' ), 'desc' => __( 'Grams, added once per parcel. One 200 g copy in a 50 g mailer is 250 g: inside the first 500 g slab.', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => '1', 'min' => '0' ) );
      $this->defaults['print_ship_mode']   = array( 'std' => 'zone', 'title' => __( 'Readers Pay for Shipping', '3d-corporate-book' ), 'desc' => __( 'By zone: the courier rate for their area. Flat: one average rate per 500 g everywhere. Free: you pay the courier (build it into the book price).', '3d-corporate-book' ), 'choices' => array( 'zone' => __( 'By zone (courier rate)', '3d-corporate-book' ), 'flat' => __( 'Flat average rate', '3d-corporate-book' ), 'free' => __( 'Free shipping', '3d-corporate-book' ) ) );
      $this->defaults['print_zones']       = array( 'std' => "ncr | 40 | 30 | 1-2\nmetro | 65 | 50 | 2-4\nindia | 75 | 60 | 3-6\nremote | 95 | 80 | 5-9", 'title' => __( 'Courier Rates from Noida', '3d-corporate-book' ), 'desc' => __( 'Prepaid parcel rates including GST: first 500 g, each extra 500 g, delivery days.', '3d-corporate-book' ), 'type' => 'textarea' );
      $this->defaults['print_terms_url']   = array( 'std' => '', 'title' => __( 'Terms of Use Page', '3d-corporate-book' ), 'desc' => __( 'Address of your Terms of Use page, linked under the cart total with your Privacy Policy (Settings > Privacy). Empty = a page called "terms-of-use", "terms-and-conditions" or "terms", if you have one.', '3d-corporate-book' ), 'type' => 'url' );
      $this->defaults['print_flat_rate']   = array( 'std' => '55', 'title' => __( 'Flat Rate per 500 g', '3d-corporate-book' ), 'desc' => __( 'Used when readers pay a flat rate: your blended average courier cost (for example 55, including GST).', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => 'any', 'min' => '0' ) );
      $this->defaults['print_coupons']     = array( 'std' => '', 'title' => __( 'Coupon Codes', '3d-corporate-book' ), 'desc' => __( 'One coupon per line: CODE | 10% or CODE | 100, and optionally | last day as YYYY-MM-DD. Takes money off the books in the cart.', '3d-corporate-book' ), 'type' => 'textarea' );
      $this->defaults['print_bundle_days'] = array( 'std' => '0', 'title' => __( 'Online Reading With Print', '3d-corporate-book' ), 'desc' => __( 'Days of online reading included with every print order (0 = none). Starts when the order is paid, or delivered for cash on delivery.', '3d-corporate-book' ), 'type' => 'number' );
      $this->defaults['print_low_stock']   = array( 'std' => '3', 'title' => __( 'Low Stock Alert', '3d-corporate-book' ), 'desc' => __( 'Email the order address when a book has this many copies left or fewer.', '3d-corporate-book' ), 'type' => 'number' );
      $this->defaults['print_return_days'] = array( 'std' => '7', 'title' => __( 'Return Window (days)', '3d-corporate-book' ), 'desc' => __( 'Readers can ask to return a delivered order within this many days, from My account. You approve or reject each request on the order screen. 0 turns returns off.', '3d-corporate-book' ), 'type' => 'number' );
      $this->defaults['invoice_business']  = array( 'std' => '', 'title' => __( 'Business Name', '3d-corporate-book' ), 'desc' => __( 'Shown on invoices. Empty = site name.', '3d-corporate-book' ), 'type' => 'text' );
      $this->defaults['invoice_gstin']     = array( 'std' => '', 'title' => __( 'GSTIN', '3d-corporate-book' ), 'desc' => __( 'Your GST number for invoices, if you have one.', '3d-corporate-book' ), 'type' => 'text' );
      $this->defaults['invoice_address']   = array( 'std' => 'Noida, Uttar Pradesh, India', 'title' => __( 'Business Address', '3d-corporate-book' ), 'desc' => __( 'Shown on invoices and packing slips.', '3d-corporate-book' ), 'type' => 'textarea' );
      $this->defaults['invoice_prefix']    = array( 'std' => 'CB-', 'title' => __( 'Invoice Number Prefix', '3d-corporate-book' ), 'desc' => __( 'Invoice numbers are this prefix plus a running number, given when an order is paid or placed with cash on delivery.', '3d-corporate-book' ), 'type' => 'text' );
      $this->defaults['shiprocket_email']    = array( 'std' => '', 'title' => __( 'Shiprocket API Email', '3d-corporate-book' ), 'desc' => __( 'Optional. From Shiprocket > Settings > API > Configure (an API user, not your login). Adds a "Send to Shiprocket" button to orders.', '3d-corporate-book' ), 'type' => 'text' );
      $this->defaults['shiprocket_password'] = array( 'std' => '', 'title' => __( 'Shiprocket API Password', '3d-corporate-book' ), 'desc' => __( 'Kept on the server.', '3d-corporate-book' ), 'type' => 'password' );
      $this->defaults['shiprocket_pickup']   = array( 'std' => 'Primary', 'title' => __( 'Shiprocket Pickup Location', '3d-corporate-book' ), 'desc' => __( 'The pickup location name exactly as in Shiprocket (your Noida address).', '3d-corporate-book' ), 'type' => 'text' );
      $this->defaults['print_free_above'] = array( 'std' => '', 'title' => __( 'Free Shipping Above', '3d-corporate-book' ), 'desc' => __( 'Orders whose books cost at least this much ship free. Leave empty for no free shipping.', '3d-corporate-book' ), 'type' => 'text' );
      $this->defaults['print_cod']        = array( 'std' => 'false', 'title' => __( 'Cash on Delivery', '3d-corporate-book' ), 'desc' => __( 'Lets readers pay the courier in cash. Online payment through Razorpay is always offered.', '3d-corporate-book' ), 'choices' => $bool );
      $this->defaults['print_email']      = array( 'std' => '', 'title' => __( 'Order Email', '3d-corporate-book' ), 'desc' => __( 'Where new order emails go. Leave empty to use the site admin email.', '3d-corporate-book' ), 'type' => 'text' );
      // Print copies: per book (book editor > Book tab).
      $this->defaults['print_sell']     = array( 'std' => 'false', 'title' => __( 'Sell Print Copy', '3d-corporate-book' ), 'desc' => __( 'On: readers can buy a printed copy of this book.', '3d-corporate-book' ), 'choices' => $bool );
      $this->defaults['print_price']    = array( 'std' => '', 'title' => __( 'Print Price', '3d-corporate-book' ), 'desc' => __( 'Price of one printed copy, for example 499.', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => 'any', 'min' => '0' ) );
      $this->defaults['custom_html']    = array( 'std' => '', 'title' => __( 'Custom HTML Below the Edition Page', '3d-corporate-book' ), 'desc' => __( 'Optional. Shown full width under the cover and prices on this book\'s page: articles, videos, embeds, shortcodes.', '3d-corporate-book' ), 'type' => 'textarea' );
      $this->defaults['print_weight']   = array( 'std' => '', 'title' => __( 'Weight of One Copy (g)', '3d-corporate-book' ), 'desc' => __( 'Grams. Empty = the weight in Global Settings > Shipping & Selling.', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => '1', 'min' => '0' ) );
      $this->defaults['print_cost']     = array( 'std' => '', 'title' => __( 'Product Cost per Copy', '3d-corporate-book' ), 'desc' => __( 'What one copy of this book costs you. Empty = the cost in Global Settings. Readers never see it.', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => 'any', 'min' => '0' ) );
      $this->defaults['print_stock']    = array( 'std' => '', 'title' => __( 'Copies in Stock', '3d-corporate-book' ), 'desc' => __( 'Leave empty if you print on demand. Goes down with each order and back up when an order is cancelled.', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => '1', 'min' => '0' ) );
      $this->defaults['google_client_id'] = array( 'std' => '', 'title' => __( 'Google Client ID', '3d-corporate-book' ), 'desc' => __( 'Adds a "Continue with Google" button to every sign-in box. Make an OAuth Client ID (type: Web application) in Google Cloud Console, Credentials, and add your site address under Authorized JavaScript origins.', '3d-corporate-book' ), 'type' => 'text' );
      $this->defaults['razorpay_webhook_secret'] = array( 'std' => '', 'title' => __( 'Razorpay Webhook Secret', '3d-corporate-book' ), 'desc' => sprintf( /* translators: %s: webhook URL */ __( 'In Razorpay Dashboard, Webhooks, add %s with the events payment.captured and refund.processed, and paste the same secret here. Payments then count even when the reader closes the tab, and refunds end access.', '3d-corporate-book' ), admin_url( 'admin-ajax.php?action=corporate_book_webhook' ) ), 'type' => 'password' );
      $this->defaults['subscription_plans']    = array( 'std' => "Monthly | 399 | 30\nYearly | 3999 | 365", 'title' => __( 'Subscription Plans', '3d-corporate-book' ), 'desc' => __( 'One plan per line: Name | Price | Days of access.', '3d-corporate-book' ), 'type' => 'textarea' );

      // Extra 3D and display features.
      $this->defaults['webgl']['choices']['hybrid'] = __( 'Hybrid: 3D on computers, 2D on phones', '3d-corporate-book' );
      $this->defaults['spiral']        = array( 'std' => 'false', 'title' => __( 'Spiral 3D Book', '3d-corporate-book' ), 'desc' => __( '3D books are bound with a metal wire, and their pages have holes for it.', '3d-corporate-book' ), 'choices' => $bool );
      $this->defaults['calendar_mode'] = array( 'std' => 'false', 'title' => __( 'Calendar Mode', '3d-corporate-book' ), 'desc' => __( '3D books are bound at the top and flip upward, like a wall calendar.', '3d-corporate-book' ), 'choices' => $bool );
      $this->defaults['tilt_up']       = array( 'std' => 0, 'title' => __( '3D Tilt Up', '3d-corporate-book' ), 'desc' => __( 'Degrees the 3D book leans back, e.g. 20.', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => 'any' ) );
      $this->defaults['tilt_left']     = array( 'std' => 0, 'title' => __( '3D Tilt Left', '3d-corporate-book' ), 'desc' => __( 'Degrees the 3D book turns to the left.', '3d-corporate-book' ), 'type' => 'number', 'attr' => array( 'step' => 'any' ) );
      $this->defaults['page_rotation'] = array( 'std' => '0', 'title' => __( 'PDF Page Rotation', '3d-corporate-book' ), 'choices' => array( '0' => '0', '90' => '90', '180' => '180', '270' => '270' ) );
      $this->defaults['shelf_image']   = array( 'std' => '', 'title' => __( 'Book Shelf Image', '3d-corporate-book' ), 'desc' => __( 'Optional shelf picture for [corporate_book books="all" shelf="true"].', '3d-corporate-book' ), 'type' => 'upload', 'placeholder' => __( 'Select an image', '3d-corporate-book' ), 'button-text' => __( 'Select Image', '3d-corporate-book' ) );
      $this->defaults['post_urls']     = array( 'std' => 'true', 'title' => __( 'Book Post URLs', '3d-corporate-book' ), 'desc' => __( 'Gives every book its own page at /business-magazine/book-name/.', '3d-corporate-book' ), 'choices' => $bool );



      $this->selective_script_loading = $this->get_config( 'selectiveScriptLoading' ) == "true";
      $external_translate = $this->get_config( 'external_translate' );
      $this->external_translate = $external_translate == "true";


      // Load admin only components.
      if ( is_admin() && !wp_doing_ajax() ) {
        $this->init_admin();
      } else { // Load frontend only components.
        $this->init_front();
      }

      // Load global components.
      $this->init_global();

      // After an update (new files, no activation): fresh addresses and no old pages left in the caches.
      if ( get_option( 'corporate_book_version' ) !== $this->version && ! get_transient( 'cb_updated' ) ) {
        set_transient( 'cb_updated', 1, HOUR_IN_SECONDS ); // servers that share a site can disagree on file times
        update_option( 'corporate_book_version', $this->version );
        update_option( 'corporate_book_flush_rules', 1 );
        add_action( 'wp_loaded', array( __CLASS__, 'purge_caches' ) );
      }

    }

    /**
     * Loads all admin related files into scope.
     *
     * @since 1.0.0
     */
    public function init_admin() {

      include_once( dirname( __FILE__ ) . '/inc/settings.php' );

      //include the metaboxes file
      include_once dirname( __FILE__ ) . "/inc/metaboxes.php";

    }

    /**
     * Loads all frontend user related files
     *
     * @since 1.0.0
     */
    public function init_front() {

      //include the shortcode parser
      include_once dirname( __FILE__ ) . "/inc/shortcode.php";

      //include the scripts and styles for front end
      add_action( 'wp_enqueue_scripts', array( $this, 'init_front_scripts' ) );

      //some custom js that need to be passed
      add_action( 'wp_print_footer_scripts', array( $this, 'hook_script' ) );

      add_action( 'template_redirect', array( $this, 'no_cache_locked_pages' ) );

    }

    /**
     * Loads all global files into scope.
     *
     * @since 1.0.0
     */
    public function init_global() {

      //include the post-type that manages the custom post
      include_once dirname( __FILE__ ) . '/inc/post-type.php';

      //protected full PDFs for books behind the subscription lock
      include_once dirname( __FILE__ ) . '/inc/protected-pdf.php';

      //reader accounts, Razorpay payments, and uploads made by the book editor
      include_once dirname( __FILE__ ) . '/inc/account.php';
      include_once dirname( __FILE__ ) . '/inc/upload.php';
      include_once dirname( __FILE__ ) . '/inc/window-pdf.php';
      include_once dirname( __FILE__ ) . '/inc/shop.php';
      include_once dirname( __FILE__ ) . '/inc/tools.php';
      include_once dirname( __FILE__ ) . '/inc/reader.php';
      include_once dirname( __FILE__ ) . '/inc/readers.php';
      include_once dirname( __FILE__ ) . '/inc/view-as.php'; // last: it can switch this page view to a guest

    }

    /**
     * Loads all script and style sheets for frontend into scope.
     *
     * @since 1.0.0
     */
    public function init_front_scripts() {

      //register scripts and style
      wp_register_script( 'corporate-book-script', plugins_url( 'assets/js/corporate_book.min.js', __FILE__ ), array( "jquery" ), $this->version, true );
      wp_register_script( 'corporate-book-3d', plugins_url( 'assets/js/corporate-book-3d.js', __FILE__ ), array( 'corporate-book-script' ), $this->version, true );
      wp_register_script( 'corporate-book-extras', plugins_url( 'assets/js/corporate-book-extras.js', __FILE__ ), array( 'corporate-book-3d' ), $this->version, true );
      wp_register_style( 'corporate-book-style', plugins_url( 'assets/css/corporate_book.min.css', __FILE__ ), array(), $this->version );

      if ( $this->selective_script_loading != true ) {
        //enqueue scripts and style
      wp_enqueue_script( 'corporate-book-script' );
      wp_enqueue_script( 'corporate-book-extras' );
      wp_enqueue_style( 'corporate-book-style' );
      }

    }

    public function add_defer_attribute( $tag, $handle ) {
      // add script handles to the array below
      $scripts_to_defer = array( 'jquery-core', 'corporate-book-script', 'corporate-book-parse-script' );

      foreach ( $scripts_to_defer as $defer_script ) {
        if ( $defer_script === $handle ) {
          return str_replace( ' src', ' data-cfasync="false" src', $tag );
        }
      }

      return $tag;
    }

    /**
     * Registers a javascript variable into HTML DOM for url access
     *
     * @since 1.0.0
     */
    public function hook_script() {

      $data = array(
          'text'             => array(
              'toggleSound'      => $this->get_translate( 'text_toggle_sound' ),
              'toggleThumbnails' => $this->get_translate( 'text_toggle_thumbnails' ),
              'toggleOutline'    => $this->get_translate( 'text_toggle_outline' ),
              'previousPage'     => $this->get_translate( 'text_previous_page' ),
              'nextPage'         => $this->get_translate( 'text_next_page' ),
              'toggleFullscreen' => $this->get_translate( 'text_toggle_fullscreen' ),
              'zoomIn'           => $this->get_translate( 'text_zoom_in' ),
              'zoomOut'          => $this->get_translate( 'text_zoom_out' ),
              'toggleHelp'       => $this->get_translate( 'text_toggle_help' ),
              'singlePageMode'   => $this->get_translate( 'text_single_page_mode' ),
              'doublePageMode'   => $this->get_translate( 'text_double_page_mode' ),
              'gotoFirstPage'    => $this->get_translate( 'text_goto_first_page' ),
              'gotoLastPage'     => $this->get_translate( 'text_goto_last_page' ),
              'share'            => $this->get_translate( 'text_share' ),
              'mailSubject'      => $this->get_translate( 'text_mail_subject' ),
              'mailBody'         => $this->get_translate( 'text_mail_body' ),
              'loading'          => $this->get_translate( 'text_loading' )
          ),
          'viewerType'       => $this->get_config( 'viewerType' ),
          'moreControls'     => $this->get_config( 'more_controls' ),
          'hideControls'     => $this->get_config( 'hide_controls' ),
          'scrollWheel'      => $this->get_config( 'scroll_wheel' ),
          'backgroundColor'  => $this->get_config( 'bg_color' ),
          'backgroundImage'  => $this->get_config( 'bg_image' ),
          'height'           => $this->get_config( 'height' ),
          'paddingLeft'      => $this->get_config( 'padding_left' ),
          'paddingRight'     => $this->get_config( 'padding_right' ),
          'controlsPosition' => $this->get_config( 'controls_position' ),
          'duration'         => $this->get_config( 'duration' ),
          'soundEnable'      => $this->get_config( 'auto_sound' ),
          'showSearchControl'=> $this->get_config( 'enable_search' ),
          'enableAnnotation' => $this->get_config( 'enable_annotation' ) == "true",
          'enableAnalytics'  => $this->get_config( 'enable_analytics' ),
          'webgl'            => $this->get_config( 'webgl' ),
          'hard'             => $this->get_config( 'hard' ),
          'maxTextureSize'   => $this->get_config( 'texture_size' ),
          'rangeChunkSize'   => $this->get_config( 'range_size' ),
          'zoomRatio'        => $this->get_config( 'zoom_ratio' ),
          'stiffness'        => $this->get_config( 'stiffness' ),
          'pageMode'         => $this->get_config( 'page_mode' ),
          'singlePageMode'   => $this->get_config( 'single_page_mode' ),
          'pageSize'         => $this->get_config( 'page_size' ),
          'autoPlay'         => $this->get_config( 'autoplay' ),
          'autoPlayDuration' => $this->get_config( 'autoplay_duration' ),
          'autoPlayStart'    => $this->get_config( 'autoplay_start' ),
          'linkTarget'       => $this->get_config( 'link_target' ),
          'sharePrefix'      => $this->get_config( 'share_prefix' ),
          'hasSpiral'              => $this->get_config( 'spiral' ),
          'calendarMode'           => $this->get_config( 'calendar_mode' ) == 'true',
          'flipbook3DTiltAngleUp'  => 0 + $this->get_config( 'tilt_up' ),
          'flipbook3DTiltAngleLeft' => 0 + $this->get_config( 'tilt_left' ),
          'pageRotation'           => (int) $this->get_config( 'page_rotation' ),
          'shelfImage'             => $this->get_config( 'shelf_image' )
      );
      // Realistic book: settings left at their old defaults move to the realistic values.
      $data['realistic'] = 'true' === $this->get_config( 'realistic' );
      if ( $data['realistic'] ) {
        $data['cover3DType']  = 'ridge';
        $data['color3DCover'] = '#0a2463'; // the navy of the magazine pages
        $data['sheetDepth']   = 2.5;
        $data['duration']     = 800 === (int) $data['duration'] ? 1200 : $data['duration'];
      }
      if ( 'true' === $this->get_config( 'paper_curl' ) ) {
        $data['flexibility'] = min( 60, max( 5, (int) $this->get_config( 'paper_curl_amount' ) ) ) / 10; // the viewer counts from 0 (flat) to 10
        $data['stiffness']   = 0.5;
      }
      if ( 'true' === $this->get_config( 'desk_tilt' ) ) {
        $data['flipbook3DTiltAngleUp']   = min( 30, max( 0, (int) $this->get_config( 'desk_tilt_back' ) ) );
        $data['flipbook3DTiltAngleLeft'] = min( 20, max( -20, (int) $this->get_config( 'desk_tilt_side' ) ) );
      }
      $data['deskScene'] = 'true' === $this->get_config( 'desk_scene' );
      $data['deskText']  = array( 'lightOff' => __( 'Turn the lamp off', '3d-corporate-book' ), 'lightOn' => __( 'Turn the lamp on', '3d-corporate-book' ) );

      //registers a variable that stores the location of plugin
      ?>
        <script data-cfasync="false" data-no-optimize="1" data-no-defer="1">
            window.corporateBookLocation = '<?php echo esc_url(plugins_url( 'assets/', __FILE__ ));?>';
            window.corporateBookWPGlobal = <?php echo wp_json_encode( $data, JSON_HEX_TAG | JSON_HEX_AMP );?>;
            // Hybrid: 3D on computers, 2D on phones.
            (function (m) { var s = [window.corporateBookWPGlobal]; for (var k in window) { if (k.indexOf('option_') === 0 && window[k]) { s.push(window[k]); } } s.forEach(function (o) { if (o.webgl === 'hybrid') { o.webgl = m ? 'false' : 'true'; } }); })(/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));
        </script>
      <?php

    }

    /**
     * Helper method for retrieving config values.
     *
     * @param string $key The config key to retrieve.
     *
     * @return string Key value on success, empty string on failure.
     * @since 1.2.6
     *
     */
    public function get_config( $key ) {

      $values = is_multisite() ? get_blog_option( null, '_corporate_book_settings', true ) : get_option( '_corporate_book_settings', true );
      $value = isset( $values[ $key ] ) ? $values[ $key ] : '';

      $default = $this->get_default( $key );

      /* set standard value */
      if ( $default !== null ) {
        $value = $this->filter_std_value( $value, $default );
      }

      return $value;

    }

    /** A book's own access rule: default, days, until, required or free. */
    public function access_mode( $book_id ) {
      $data = get_post_meta( $book_id, '_corporate_book_data', true );
      $mode = is_array( $data ) && isset( $data['subscription'] ) ? $data['subscription'] : 'default';
      return in_array( $mode, array( 'days', 'until', 'required', 'free' ), true ) ? $mode : 'default';
    }

    /**
     * Whether a book is behind the subscription lock: the book's own setting first, then the global one.
     *
     * @param int $book_id Book post ID.
     *
     * @return bool
     */
    public function book_is_locked( $book_id, $ignore_free_days = false ) {
      $mode = $this->access_mode( $book_id );
      if ( 'free' === $mode || ( ! $ignore_free_days && '' !== $this->free_until( $book_id ) ) ) {
        return false;
      }
      return 'required' === $mode || 'true' === $this->get_config( 'subscription_enable' );
    }

    /** Whether a book gets a "Free" tag: everyone can read all of it now, while others need a subscription. */
    public function is_free( $book_id ) {
      return ! $this->book_is_locked( $book_id ) && ( 'true' === $this->get_config( 'subscription_enable' ) || 'free' === $this->access_mode( $book_id ) || '' !== $this->free_until( $book_id ) );
    }

    /**
     * Last day (YYYY-MM-DD, site time) a book is free for everyone, or '' when it is not free for a limited time now:
     * the site-wide promotion, the book's own last free day, or its first days after publishing, whichever ends later.
     *
     * @param int  $book_id Book post ID.
     * @param bool $past    Also answer when that day is over.
     *
     * @return string
     */
    public function free_until( $book_id, $past = false ) {
      $data  = get_post_meta( $book_id, '_corporate_book_data', true );
      $data  = is_array( $data ) ? $data : array();
      $mode  = $this->access_mode( $book_id );
      $dates = array( (string) $this->get_config( 'subscription_free_until' ) );
      // A date typed in the book counts even when the choice above it was left alone.
      if ( isset( $data['free_until'] ) && in_array( $mode, array( 'default', 'until' ), true ) ) {
        $dates[] = (string) $data['free_until'];
      }
      $days = 0;
      if ( 'days' === $mode ) {
        $days = isset( $data['free_days'] ) && (int) $data['free_days'] > 0 ? (int) $data['free_days'] : 7;
      } elseif ( 'default' === $mode ) {
        $days = (int) $this->get_config( 'subscription_free_days' );
      }
      if ( $days > 0 && 'publish' === get_post_status( $book_id ) ) {
        // Whole days in the site's time zone; the publish day is day 1.
        $dates[] = gmdate( 'Y-m-d', strtotime( get_post_time( 'Y-m-d', false, $book_id ) . ' +' . ( $days - 1 ) . ' days UTC' ) );
      }
      $today = wp_date( 'Y-m-d' );
      $last  = '';
      foreach ( $dates as $date ) {
        if ( preg_match( '/^\d{4}-\d{2}-\d{2}$/', $date ) && ( $past || $date >= $today ) && $date > $last ) {
          $last = $date;
        }
      }
      return $last;
    }

    /**
     * Whether the current reader may read every page of a book.
     *
     * @param int $book_id Book post ID.
     *
     * @return bool
     */
    public function user_has_access( $book_id ) {
      if ( ! $this->book_is_locked( $book_id ) ) {
        return true;
      }
      if ( ! is_user_logged_in() ) {
        return false;
      }
      // Authors and editors of the book always read it in full.
      if ( current_user_can( 'edit_post', $book_id ) ) {
        return true;
      }
      $user       = wp_get_current_user();
      $roles      = array_filter( explode( ',', (string) $this->get_config( 'subscription_roles' ) ) );
      $subscribed = array() !== array_intersect( $roles, (array) $user->roles ) || Corporate_Book_Account::is_active( $user->ID );
      return (bool) apply_filters( 'corporate_book_user_is_subscribed', $subscribed, $user, (int) $book_id );
    }

    /**
     * URL of the book's preview PDF, or '' when it has none.
     *
     * @param int $book_id Book post ID.
     *
     * @return string
     */
    public function preview_url( $book_id ) {
      $data = get_post_meta( $book_id, '_corporate_book_data', true );
      $id   = is_array( $data ) && ! empty( $data['preview_pdf'] ) ? (int) $data['preview_pdf'] : 0;
      $url  = $id ? wp_get_attachment_url( $id ) : '';
      return $url ? $url : '';
    }

    /**
     * Number of free preview pages for a book of $total pages (at least 1). A free account can open more of them.
     *
     * @param int       $total     Page count.
     * @param bool|null $signed_in For a signed-in reader; null = whoever is reading now.
     *
     * @return int
     */
    public function preview_pages( $total, $signed_in = null ) {
      $percent   = (int) $this->get_config( 'subscription_preview_percent' );
      $signed_in = null === $signed_in ? is_user_logged_in() : $signed_in;
      if ( $signed_in ) {
        $percent = max( $percent, (int) $this->get_config( 'subscription_preview_member' ) );
      }
      return max( 1, min( max( 1, (int) $total ), (int) ceil( $total * $percent / 100 ) ) );
    }

    /**
     * Options the viewer needs to show the lock after the preview.
     *
     * @return array
     */
    public function lock_options() {
      return array(
          'title'   => $this->get_translate( 'text_locked' ),
          'text'    => $this->get_translate( 'text_subscribe' ),
          'back'    => __( 'Back to preview', '3d-corporate-book' ),
          /* translators: 1: first free page, 2: last free page, 3: all pages */
          'pages'   => __( 'Free preview: pages %1$d to %2$d of %3$d', '3d-corporate-book' ),
          // Sign-in and sign-up forms for guests; plans or the subscribe link for signed-in readers.
          'account' => Corporate_Book_Account::box(),
      );
    }

    /**
     * Stops browsers and page caches from storing pages with books, which differ per reader and per day.
     */
    public function no_cache_locked_pages() {
      $post  = get_queried_object();
      $books = $post instanceof WP_Post && ( 'corporate_book' === $post->post_type || false !== strpos( $post->post_content, '[corporate_book' ) );
      if ( $books || is_post_type_archive( 'corporate_book' ) ) {
        self::no_cache();
      }
    }

    /**
     * Marks this answer as never to be cached: for cache plugins, for LiteSpeed servers (which ignore the usual
     * header) and for CDNs. The shortcodes call it too, so books placed with a page builder are covered.
     */
    public static function no_cache() {
      if ( ! defined( 'DONOTCACHEPAGE' ) ) {
        define( 'DONOTCACHEPAGE', true );
      }
      do_action( 'litespeed_control_set_nocache', 'corporate book' );
      if ( ! headers_sent() ) {
        nocache_headers();
        header( 'X-LiteSpeed-Cache-Control: no-cache' );
        header( 'CDN-Cache-Control: no-store' );
      }
    }

    /** Empties page caches after a change that decides what readers see, or readers keep getting the old pages. */
    public static function purge_caches() {
      do_action( 'litespeed_purge_all', 'Corporate Book' );
      if ( ! defined( 'LSCWP_V' ) && ! headers_sent() ) {
        header( 'X-LiteSpeed-Purge: *' );
      }
      foreach ( array( 'rocket_clean_domain', 'wp_cache_clear_cache', 'w3tc_flush_posts', 'sg_cachepress_purge_cache' ) as $purge ) {
        if ( function_exists( $purge ) ) {
          $purge();
        }
      }
    }

    /**
     * The visitor's address, to count attempts. Behind a CDN or proxy every visitor arrives from the proxy's address,
     * so the address it passes on is added; never used to give access.
     */
    public static function client_ip() {
      $ip = '';
      foreach ( array( 'REMOTE_ADDR', 'HTTP_CF_CONNECTING_IP', 'HTTP_X_REAL_IP', 'HTTP_X_FORWARDED_FOR' ) as $key ) {
        $part = isset( $_SERVER[ $key ] ) ? trim( strtok( sanitize_text_field( wp_unslash( $_SERVER[ $key ] ) ), ',' ) ) : '';
        $ip  .= filter_var( $part, FILTER_VALIDATE_IP ) ? '|' . $part : '';
      }
      return $ip;
    }

    public function get_global_config( $key ) {
      return $this->get_config( $key );
    }


    /**
     * Helper method for retrieving global check values.
     *
     * @param string $key  The config key to retrieve.
     *
     * @return string Key value on success, empty string on failure.
     * @since 1.0.0
     *
     */
    public function global_config( $key ) {//todo name is not proper

      $global_value = $this->get_global_config( $key );
      $value = isset( $this->defaults[ $key ] ) ? is_array( $this->defaults[ $key ] ) ? isset( $this->defaults[ $key ]['choices'][ $global_value ] )
          ? $this->defaults[ $key ]['choices'][ $global_value ] : $global_value : $global_value : $global_value;

      return $value;

    }

    public function get_translate( $key ) {
      if ( $this->external_translate == true ) {
        return $this->get_default( $key );
      } else {
        return $this->get_config( $key );
      }
    }

    /**
     * Helper method for retrieving default values.
     *
     * @param string $key The config key to retrieve.
     *
     * @return string Key value on success, empty string on failure.
     * @since 1.0.0
     *
     */
    public function get_default( $key ) {

      $default = isset( $this->defaults[ $key ] ) ? is_array( $this->defaults[ $key ] ) ? isset( $this->defaults[ $key ]['std'] ) ? $this->defaults[ $key ]['std'] : '' : $this->defaults[ $key ] : '';

      return $default;

    }

    /**
     * Helper function to filter standard option values.
     *
     * @param mixed $value Saved string or array value
     * @param mixed $std   Standard string or array value
     *
     * @return    mixed     String or array
     *
     * @access    public
     * @since     1.0.0
     */
    public function filter_std_value( $value = '', $std = '' ) {

      $std = maybe_unserialize( $std );

      if ( is_array( $value ) && is_array( $std ) ) {

        foreach ( $value as $k => $v ) {

          if ( '' === $value[ $k ] && isset( $std[ $k ] ) ) {

            $value[ $k ] = $std[ $k ];

          }

        }

      } else {
        if ( '' === $value && $std !== null ) {

          $value = $std;

        }
      }

      return $value;

    }


    /**
     * Helper function to create settings boxes
     *
     * @access    public
     *
     * @param        $key
     * @param null   $setting
     * @param null   $value
     * @param null   $global_key
     * @param string $global_value
     *
     * @since     1.2.6
     *
     */
    public function create_setting( $key, $setting = null, $value = null, $global_key = null, $global_value = '' ) {

      $setting = is_null( $setting ) ? $this->defaults[ $key ] : $setting;
      if ( is_null( $setting ) ) {
        echo "<!--    " . esc_html( $key ) . " Not found   -->";

        return;
      }
      $type = isset( $setting['type'] ) ? $setting['type'] : '';
      $value = is_null( $value ) ? $this->get_global_config( $key ) : $value;
      $condition = isset( $setting['condition'] ) ? $setting['condition'] : '';
      $class = isset( $setting['class'] ) ? $setting['class'] : '';
      $placeholder = isset( $setting['placeholder'] ) ? $setting['placeholder'] : '';
      $desc = isset( $setting['desc'] ) ? $setting['desc'] : '';
      $title = isset( $setting['title'] ) ? $setting['title'] : '';
      if ( $title == 'std' ) {//useful in translate settings
        $title = $this->get_default( $key );
      }
      $global_attr = !is_null( $global_key ) ? $global_key : "";
      $global_face_value = $global_value;

      echo '<div id="corporate_book_' . esc_attr( $key ) . '_box" class="df-box ' . esc_attr( $class ) . '" data-condition="' . esc_attr( $condition ) . '">
      <div class="df-label"><label for="corporate_book_' . esc_attr( $key ) . '" >
				' . esc_attr( $title ) . '
			</label></div>';
      echo '<div class="df-option">';
      if ( isset( $setting['choices'] ) && is_array( $setting['choices'] ) ) {

        echo '<div class="df-select">
				<select name="_corporate_book[' . esc_attr( $key ) . ']" id="corporate_book_' . esc_attr( $key ) . '" class="" data-global="' . esc_attr( $global_attr ) . '">';

        /** @noinspection PhpCastIsUnnecessaryInspection */
        foreach ( (array) $setting['choices'] as $val => $label ) {

          if ( is_null( $global_key ) && $val === "global" ) {
            continue;
          }

          echo '<option value="' . esc_attr( $val ) . '" ' . selected( $value, $val, false ) . '>' . esc_attr( $label ) . '</option>';

          //				}
        }
        echo '</select>';
        $global_face_value = $this->global_config( $key );

      } else if ( $type == 'upload' ) {
        $tooltip = isset( $setting['button-tooltip'] ) ? $setting['button-tooltip'] : 'Select';
        $button_text = isset( $setting['button-text'] ) ? $setting['button-text'] : 'Select';
        echo '<div class="df-upload">
				<input placeholder="' . esc_attr( $placeholder ) . '" type="text" name="_corporate_book[' . esc_attr( $key ) . ']" id="corporate_book_' . esc_attr( $key ) . '"
				       value="' . esc_attr( $value ) . '"
				       class="widefat df-upload-input " data-global="' . esc_attr( $global_attr ) . '"/>
				<a href="javascript:void(0);" id="corporate_book_upload_' . esc_attr( $key ) . '"
				   class="df-upload-media df-button button button-primary light"
				   title="' . esc_attr( $tooltip ) . '">
					' . esc_attr( $button_text ) . '
				</a>';

      } else if ( $type == 'textarea' ) {
        echo '<div class="">
				<textarea rows="3" cols="40" name="_corporate_book[' . esc_attr( $key ) . ']" id="corporate_book_' . esc_attr( $key ) . '"
				          class="" data-global="' . esc_attr( $global_attr ) . '">' . esc_attr( $value ) . '</textarea>';
      } else {
        $attrHTML = ' ';

        if ( isset( $setting['attr'] ) ) {
          foreach ( $setting['attr'] as $attr_key => $attr_value ) {
            $attrHTML .= $attr_key . "=" . $attr_value . " ";
          }
        }

        echo '<div class="">
				<input  placeholder="' . esc_attr( $placeholder ) . '" value="' . esc_attr( $value ) . '" type="' . esc_attr( $type ) . '" ' . esc_attr( $attrHTML ) . ' name="_corporate_book[' . esc_attr( $key ) . ']" id="corporate_book_' . esc_attr( $key ) . '" class="" data-global="' . esc_attr( $global_attr ) . '"/>';
      }

      if ( !is_null( $global_key ) ) {
        echo '<div class="df-global-value" data-global-value="' . esc_attr( $global_value ) . '"><i>Default:</i>
					<code>' . esc_attr( $global_face_value ) . '</code></div>';
      }
      echo '</div>
			<div class="df-desc">
				' . wp_kses_post($desc) . '
			</div></div>
		</div>';

    }


    function is_plugin_active( $plugin ) {
      return in_array( $plugin, (array) get_option( 'active_plugins', array() ) );
    }

    public function create_separator( $title = '' ) {
      echo '<div class="df-box df-box-separator">' . esc_html($title) . '</div>';
    }

    /**
     * Returns the singleton instance of the class.
     *
     * @return object Corporate_Book object.
     * @since 1.0.0
     *
     */
    public static function get_instance() {

      if ( !isset( self::$instance ) && !( self::$instance instanceof Corporate_Book ) ) {
        self::$instance = new Corporate_Book();
      }

      return self::$instance;

    }

  }

  // Sites that already have rewrite rules saved need them rebuilt, or book pages give 404.
  register_activation_hook( __FILE__, function () {
    update_option( 'corporate_book_flush_rules', 1 );
    // Pages cached while the plugin was off show the bare shortcodes.
    Corporate_Book::purge_caches();
  } );

  //Load the Corporate Book Plugin Class
  $corporate_book = Corporate_Book::get_instance();
}




/*Avoid PHP closing tag to prevent "Headers already sent"*/
